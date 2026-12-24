import type { FeedPerson, Photo, Taste } from "@tact/api"
import { memo, type ReactNode, useCallback, useMemo, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated"
import { scheduleOnUI } from "react-native-worklets"
import { tasteDrawings } from "../profile/drawings.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Drawing } from "../ui/Drawing.tsx"
import { BackButton, Diamond, DotsButton, Eye, FilterButton } from "../ui/icons.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { PortraitLines } from "../ui/Portrait.tsx"
import { Shade } from "../ui/Shade.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, lookColors } from "../ui/theme.ts"
import { Details } from "./Details.tsx"
import { LikeButton } from "./LikeButton.tsx"
import { PersonVideo } from "./PersonVideo.tsx"
import { type Sideways, type Swipes, useSideways, useSwipes } from "./swiping.ts"

/** What stays free on the right, for the diamond and the heart. */
const BUTTONS_ROOM = 58 + 10 + 58 + 14

interface PersonPagesProps {
  readonly person: FeedPerson
  /** Only for someone they have a chat with. */
  readonly name?: string | undefined
  readonly ownTastes: ReadonlyArray<Taste>
  readonly width: number
  readonly height: number
  /** The phone's own bar above. */
  readonly inset: number
  readonly liked?: boolean
  /** On the screen, with nothing over them. */
  readonly active: boolean
  /** Moves the feed to the people above and below, where there are any. */
  readonly people?: Swipes
  /** Where they are among them. */
  readonly slot: number
  readonly sideways: SharedValue<Sideways>
  /** Without these there are no buttons for them, because the two have a chat already. */
  readonly onLike?: (person: FeedPerson) => void
  readonly onDiamond?: (person: FeedPerson) => void
  readonly onFilters?: () => void
  /** For a profile that is a screen of its own. */
  readonly onBack?: () => void
  /** To block or report them. */
  readonly onSafety: (person: FeedPerson) => void
  /** Lies on the first page only, so that it hides nothing about the person. */
  readonly note?: ReactNode
}

/**
 * One person fills the screen. Moving sideways goes through their pages in a
 * circle: the words on the first photo, the same photo alone, the other photos, the
 * video and the details.
 */
export const PersonPages = memo(function PersonPages({
  person,
  name,
  ownTastes,
  width,
  height,
  inset,
  liked = false,
  active,
  people,
  slot,
  sideways,
  onLike,
  onDiamond,
  onFilters,
  onBack,
  onSafety,
  note,
}: PersonPagesProps) {
  const texts = useTexts()
  const { photos, video, details, age, online } = person
  const [page, setPage] = useState(0)
  const [seen, setSeen] = useState<ReadonlyArray<Photo["id"]>>([])
  // The first and the last page are there twice, so that the circle has no end.
  const count = (photos.length === 0 ? 1 : photos.length + 1) + (video ? 1 : 0) + 1
  const places = useMemo(
    () => ({
      offsetOf: (place: number) => {
        "worklet"
        return place * width
      },
      closest: (place: number) => {
        "worklet"
        return place
      },
      same: (place: number) => {
        "worklet"
        return ((place - 1 + count) % count) + 1
      },
    }),
    [width, count],
  )
  const onPlace = useCallback((place: number) => setPage((place - 1 + count) % count), [count])
  const pages = useSwipes(1, places, onPlace)
  const { offset } = pages
  useSideways(sideways, slot, pages)
  const next = () => scheduleOnUI(pages.step, 1)
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -offset.value }] }))
  // While the words leave, the photo stays where it is and grows a little.
  const still = useAnimatedStyle(() => {
    const gone = interpolate(offset.value, [width, width * 2], [0, 1], Extrapolation.CLAMP)
    return { transform: [{ translateX: gone * width }, { scale: 1 + gone * 0.08 }] }
  })

  const top = inset + 8
  const about = [
    ...(name === undefined ? [] : [name]),
    String(age),
    ...(person.distance === null ? [] : [texts.feed.away(person.distance)]),
    ...(online ? [texts.feed.online] : []),
  ].join(", ")
  const shared = details.tastes.find((taste) => ownTastes.includes(taste))
  const isHidden = (photo: Pick<Photo, "id" | "state">) =>
    photo.state === "blurred" && !seen.includes(photo.id)
  const press = (photo: Pick<Photo, "id" | "state"> | undefined) =>
    photo && isHidden(photo) ? setSeen([...seen, photo.id]) : next()

  const paddingRight = onLike ? BUTTONS_ROOM : 0

  const words = (
    <>
      {photos.length === 0
        ? person.hidesPhotos && (
            <Text look="label" color={colors.gold} style={{ fontSize: 15, marginBottom: 10 }}>
              {texts.feed.photosLater}
            </Text>
          )
        : shared && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 10 }}>
              <Drawing lines={tasteDrawings[shared]} size={26} />
              <Text look="label" color={colors.gold} style={{ flexShrink: 1, fontSize: 15 }}>
                {texts.feed.both[shared]}
              </Text>
            </View>
          )}
      {details.line !== "" && (
        <Text look="step" style={{ fontSize: 33, lineHeight: 38, marginBottom: 16 }}>
          {details.line}
        </Text>
      )}
      <View style={{ minHeight: 58, justifyContent: "center", paddingRight }}>
        <Text look="label" style={{ fontSize: 15 }}>
          {about}
        </Text>
        {details.hereFor && (
          <Text look="label" style={{ fontSize: 15 }}>
            {texts.feed.hereFor[details.hereFor]}
          </Text>
        )}
      </View>
    </>
  )

  const inShort = (
    <View style={{ minHeight: 58, justifyContent: "center", paddingRight }}>
      <Text look="label" style={{ fontSize: 15 }}>
        {about}
      </Text>
    </View>
  )

  /** `place` is where the page is in the row, which starts with a copy of the last one. */
  const first = (place: number) => {
    const main = photos[0]
    const copy = place !== 1
    return (
      <Page key={place} width={width} hidden={copy || page !== 0}>
        {main ? (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, !copy && still]}>
              <PhotoView photo={main} hidden={isHidden(main)} priority={active ? "high" : "low"} />
            </Animated.View>
            <Shade edge="bottom" height={430} />
          </>
        ) : (
          <View
            style={{
              position: "absolute",
              inset: 0,
              alignItems: "center",
              justifyContent: "center",
              paddingBottom: height * 0.18,
              backgroundColor: lookColors[details.look],
            }}
          >
            <PortraitLines width={Math.min(width * 0.8, height * 0.42)} />
          </View>
        )}
        <PhotoButton
          label={main ? texts.photos.one(1) : texts.feed.more}
          hidden={main !== undefined && isHidden(main)}
          onPress={() => press(main)}
        />
        <Words>{words}</Words>
      </Page>
    )
  }
  const last = (place: number) => (
    <Page key={place} width={width} hidden={place === 0 || page !== count - 1}>
      <Details person={person} ownTastes={ownTastes} top={top + 48} height={height} />
    </Page>
  )

  return (
    <View style={{ width, height, overflow: "hidden", backgroundColor: colors.ground }}>
      <Animated.View
        style={[{ flexDirection: "row", width: (count + 2) * width, height: "100%" }, row]}
      >
        {last(0)}
        {first(1)}
        {photos.map((photo, at) => (
          <Page key={photo.id} width={width} hidden={page !== at + 1}>
            {/* The photo of the first page still shows here. */}
            {at > 0 && (
              <PhotoView
                photo={photo}
                hidden={isHidden(photo)}
                priority={active ? "normal" : "low"}
              />
            )}
            <Shade edge="bottom" height={190} />
            <PhotoButton
              label={texts.photos.one(at + 1)}
              hidden={isHidden(photo)}
              onPress={() => press(photo)}
            />
            <Words>{inShort}</Words>
          </Page>
        ))}
        {video && (
          <Page key={video.id} width={width} hidden={page !== count - 2}>
            {isHidden(video) ? (
              <PhotoButton label={texts.feed.video} hidden onPress={() => press(video)} />
            ) : (
              // Phones can play only a few videos at once, so the others are not even loaded.
              active &&
              page === count - 2 && (
                <PersonVideo video={video} onPress={() => press(video)}>
                  <Shade edge="bottom" height={340} />
                </PersonVideo>
              )
            )}
            <Words>{inShort}</Words>
          </Page>
        )}
        {last(count)}
        {first(count + 1)}
      </Animated.View>

      {page < count - 1 && photos.length > 0 && <Shade edge="top" height={top + 90} />}
      <View
        style={{
          position: "absolute",
          top,
          left: 24,
          right: 24,
          height: 44,
          flexDirection: "row",
          justifyContent: "space-between",
          pointerEvents: "box-none",
        }}
      >
        <View
          accessible
          accessibilityLabel={texts.feed.page(page + 1, count)}
          // Screen readers take the swipes for themselves.
          accessibilityActions={[
            { name: "nextPage", label: texts.feed.nextPage },
            ...(people
              ? [
                  { name: "nextPerson", label: texts.feed.nextPerson },
                  { name: "personBefore", label: texts.feed.personBefore },
                ]
              : []),
          ]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === "nextPage") next()
            else if (people) scheduleOnUI(people.step, actionName === "nextPerson" ? 1 : -1)
          }}
          style={{
            position: "absolute",
            inset: 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            pointerEvents: "none",
          }}
        >
          {Array.from({ length: count }, (_, at) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: they only differ in their place
              key={at}
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: colors.text,
                opacity: at === page ? 1 : 0.45,
              }}
            />
          ))}
        </View>
        {onFilters && <FilterButton label={texts.filters.open} onPress={onFilters} />}
        {onBack && <BackButton label={texts.common.back} onPress={onBack} />}
        {page === count - 1 && (
          <View style={{ marginRight: -10 }}>
            <DotsButton label={texts.safety.more} onPress={() => onSafety(person)} />
          </View>
        )}
      </View>
      {page === 0 && note}
      <View
        style={{
          position: "absolute",
          right: 22,
          bottom: 14,
          flexDirection: "row",
          gap: 10,
          pointerEvents: "box-none",
        }}
      >
        {onDiamond && (
          <RoundButton
            label={texts.diamonds.open}
            color={colors.label}
            onPress={() => onDiamond(person)}
          >
            <Diamond />
          </RoundButton>
        )}
        {onLike && <LikeButton liked={liked} onPress={() => onLike(person)} />}
      </View>
    </View>
  )
})

function RoundButton({
  label,
  color,
  onPress,
  children,
}: {
  label: string
  color: string
  onPress: () => void
  children: ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: color,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      {children}
    </Pressable>
  )
}

/** Only the page in front is there for screen readers. */
function Page({
  width,
  hidden,
  children,
}: {
  width: number
  hidden: boolean
  children: ReactNode
}) {
  return (
    <View
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      aria-hidden={hidden}
      style={{ width, height: "100%" }}
    >
      {children}
    </View>
  )
}

/** All of a photo can be pressed: to see it, or to go on. */
function PhotoButton({
  label,
  hidden,
  onPress,
}: {
  label: string
  hidden: boolean
  onPress: () => void
}) {
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hidden ? `${label}, ${texts.feed.tapToSee}` : label}
      onPress={onPress}
      style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}
    >
      {hidden && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingVertical: 14,
            paddingHorizontal: 22,
            marginBottom: 60,
            borderRadius: 26,
            backgroundColor: colors.label,
          }}
        >
          <Eye />
          <Text look="label">{texts.feed.tapToSee}</Text>
        </View>
      )}
    </Pressable>
  )
}

/** Fingers go through the words to the photo behind them. */
const Words = ({ children }: { children: ReactNode }) => (
  <View style={{ position: "absolute", left: 22, right: 22, bottom: 14, pointerEvents: "none" }}>
    {children}
  </View>
)
