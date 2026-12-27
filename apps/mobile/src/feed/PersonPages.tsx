import type { FeedPerson, Photo, ReportedPage } from "@tact/api"
import { memo, type ReactNode, useCallback, useMemo, useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
} from "react-native-reanimated"
import { scheduleOnUI } from "react-native-worklets"
import { Mark } from "../compare/Mark.tsx"
import { MarkSheet } from "../compare/MarkSheet.tsx"
import type { InCommon } from "../profile/shared.ts"
import { hereForStickers } from "../profile/stickers.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Diamond, PictureButton } from "../ui/icons.tsx"
import { EDGE, Paper, TornEdge, TornSide } from "../ui/Paper.tsx"
import { PhotoView, PhotoWaits } from "../ui/PhotoView.tsx"
import { Scene } from "../ui/Scene.tsx"
import { TopShade } from "../ui/Shade.tsx"
import { Sticker } from "../ui/Sticker.tsx"
import { BACK_LEFT, BACK_SIZE } from "../ui/space.ts"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, lookSurfaces, surfaces } from "../ui/theme.ts"
import { Details } from "./Details.tsx"
import { FirstPage, useFirstPage, WordsPaper } from "./FirstPage.tsx"
import { LikeButton } from "./LikeButton.tsx"
import { PersonVideo } from "./PersonVideo.tsx"
import { type Sideways, type Swipes, useSideways, useSwipes } from "./swiping.ts"

/** Their own line, as large as in the design. */
const LARGE = { fontSize: 32, lineHeight: 36 }
const SMALLER = { fontSize: 24, lineHeight: 28 }
const SMALL_PAGE = 620
const LONG_LINE = 70

interface PersonPagesProps {
  readonly person: FeedPerson
  /** Only for someone they have a chat with. */
  readonly name?: string | undefined
  readonly own: InCommon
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
  /** To block or report them, with the page that is open. */
  readonly onSafety: (person: FeedPerson, open: ReportedPage) => void
  /** Lies on the first page and moves with it, so that it hides nothing about the person. */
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
  own,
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
  const second = useRef(0)
  const [explaining, setExplaining] = useState(false)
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
  // The photo is as large as it is alone, and drawn smaller while the words are under it.
  // When they leave, it stays where it is and grows into the room.
  const firstPage = useFirstPage(height)
  const part = firstPage.picture / height
  // A little wider, or a line of the ground would show at its sides.
  const wide = Math.ceil(width / part) + 2
  const alone = useDerivedValue(() =>
    interpolate(offset.value, [width, width * 2], [0, 1], Extrapolation.CLAMP),
  )
  const still = useAnimatedStyle(() => {
    const gone = alone.value
    return { transform: [{ translateX: gone * width }, { scale: part + gone * (1 - part) }] }
  })

  // Words on the photo stay as large as others.
  const asLarge = useAnimatedStyle(() => ({
    transform: [{ scale: 1 / (part + alone.value * (1 - part)) }],
  }))

  // The paper below the photo is gone once the photo fills the screen.
  const below = useAnimatedStyle(() => ({ transform: [{ translateY: alone.value * EDGE }] }))

  const top = inset + 8
  const surface = lookSurfaces[details.look]
  const { ground } = surfaces[surface]
  const about = [
    ...(name === undefined ? [] : [name]),
    String(age),
    ...(person.distance === null ? [] : [texts.feed.away(person.distance)]),
    ...(online ? [texts.feed.online] : []),
  ].join(", ")
  const isHidden = (photo: Pick<Photo, "id" | "state">) =>
    photo.state === "blurred" && !seen.includes(photo.id)
  const press = (photo: Pick<Photo, "id" | "state"> | undefined) =>
    photo && isHidden(photo) ? setSeen([...seen, photo.id]) : next()

  const openPage = (): ReportedPage => {
    if (page === 0) return { page: "first", photo: photos[0]?.id ?? null }
    if (video && page === count - 2) {
      return { page: "video", video: video.id, second: second.current }
    }
    const photo = photos[page - 1]
    return photo ? { page: "photo", photo: photo.id } : { page: "details" }
  }

  const hasButtons = onLike !== undefined
  const { hereFor } = details
  // On a small phone, a long one would leave little of the photo.
  const isTight = height < SMALL_PAGE && details.line.length > LONG_LINE
  const words = (
    <>
      {details.line !== "" && (
        <Text look="step" style={[isTight ? SMALLER : LARGE, { marginBottom: 14 }]}>
          {details.line}
        </Text>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {hereFor && <Sticker name={hereForStickers[hereFor]} height={54} />}
        <View style={{ flex: 1 }}>
          {hereFor && <Text look="strong">{texts.feed.hereFor[hereFor]}</Text>}
          <Text>{about}</Text>
        </View>
      </View>
    </>
  )

  /** `place` is where the page is in the row, which starts with a copy of the last one. */
  const first = (place: number) => {
    const main = photos[0]
    const copy = place !== 1
    return (
      <Page key={place} width={width} hidden={copy || page !== 0}>
        {main ? (
          <>
            <Animated.View
              style={[
                {
                  position: "absolute",
                  top: 0,
                  left: (width - wide) / 2,
                  width: wide,
                  height,
                  transformOrigin: "top",
                },
                copy ? { transform: [{ scale: part }] } : still,
              ]}
            >
              <View style={{ flex: 1, overflow: "hidden" }}>
                <PhotoView
                  waits={
                    <Animated.View
                      style={[
                        StyleSheet.absoluteFill,
                        copy ? { transform: [{ scale: 1 / part }] } : asLarge,
                      ]}
                    >
                      <PhotoWaits />
                    </Animated.View>
                  }
                  photo={main}
                  hidden={isHidden(main)}
                  priority={active ? "high" : "low"}
                />
              </View>
              {!copy && (
                <Animated.View style={[styles.below, below]}>
                  <TornEdge seed={8} style={{ bottom: 0 }} />
                </Animated.View>
              )}
            </Animated.View>
            <Loose place={place} width={width} offset={offset}>
              <WordsPaper words={copy ? undefined : firstPage.words} buttons={hasButtons}>
                {words}
              </WordsPaper>
            </Loose>
          </>
        ) : (
          <FirstPage
            page={copy ? { ...firstPage, words: undefined } : firstPage}
            buttons={hasButtons}
            picture={<NoPhotos person={person} />}
          >
            {words}
          </FirstPage>
        )}
        <PhotoButton
          label={main ? texts.photos.one(1) : texts.feed.more}
          hidden={main !== undefined && isHidden(main)}
          upTo={part}
          onPress={() => press(main)}
        />
        {note}
      </Page>
    )
  }
  const last = (place: number) => (
    <Page key={place} width={width} hidden={place === 0 || page !== count - 1} above>
      <Loose place={place} width={width} offset={offset}>
        <Details person={person} own={own} top={top + 48} width={width} height={height} />
        <TornSide side="left" seed={6} />
        <TornSide side="right" seed={7} />
      </Loose>
    </Page>
  )

  return (
    <On surface={surface}>
      <View style={{ width, height, overflow: "hidden", backgroundColor: ground }}>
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
                  waits={<PhotoWaits />}
                  photo={photo}
                  hidden={isHidden(photo)}
                  priority={active ? "normal" : "low"}
                />
              )}
              <PhotoButton
                label={texts.photos.one(at + 1)}
                hidden={isHidden(photo)}
                onPress={() => press(photo)}
              />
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
                  <PersonVideo
                    video={video}
                    buttons={hasButtons}
                    second={second}
                    onPress={() => press(video)}
                  />
                )
              )}
            </Page>
          )}
          {last(count)}
          {first(count + 1)}
        </Animated.View>

        <TopShade height={inset + 36} />
        <View
          style={{
            position: "absolute",
            top,
            left: BACK_LEFT,
            right: 16,
            height: BACK_SIZE,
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
              pointerEvents: "none",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                paddingVertical: 7,
                paddingHorizontal: 10,
                borderRadius: 12,
                backgroundColor: colors.label,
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
                    backgroundColor: colors.paper,
                    opacity: at === page ? 1 : 0.45,
                  }}
                />
              ))}
            </View>
          </View>
          {onFilters && (
            <PictureButton icon="filter" label={texts.filters.open} onPress={onFilters} />
          )}
          {onBack && <PictureButton icon="back" label={texts.common.back} onPress={onBack} />}
          <View style={{ marginLeft: "auto", flexDirection: "row", gap: 4 }}>
            {person.matchingPhotos > 0 && page === count - 1 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={texts.compare.mark.title(person.matchingPhotos)}
                onPress={() => setExplaining(true)}
                style={({ pressed }) => ({
                  width: BACK_SIZE,
                  height: BACK_SIZE,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Mark size={36} />
              </Pressable>
            )}
            <PictureButton
              icon="dots"
              label={texts.safety.more}
              onPress={() => onSafety(person, openPage())}
            />
          </View>
        </View>
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 24,
            flexDirection: "row",
            justifyContent: "center",
            gap: 18,
            pointerEvents: "box-none",
          }}
        >
          {onDiamond && person.takesNotes && (
            <RoundButton label={texts.diamonds.open} onPress={() => onDiamond(person)}>
              <Diamond color={colors.ink} />
            </RoundButton>
          )}
          {onLike && <LikeButton liked={liked} onPress={() => onLike(person)} />}
        </View>
        {explaining && (
          <MarkSheet count={person.matchingPhotos} onClose={() => setExplaining(false)} />
        )}
      </View>
    </On>
  )
})

function RoundButton({
  label,
  onPress,
  children,
}: {
  label: string
  onPress: () => void
  children: ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 62,
        height: 62,
        borderRadius: 31,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.paper,
        boxShadow: "0 4px 10px rgba(10,30,27,0.35)",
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
  above = false,
  children,
}: {
  width: number
  hidden: boolean
  /** Its torn sides lie over the pages next to it. */
  above?: boolean
  children: ReactNode
}) {
  return (
    <View
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      aria-hidden={hidden}
      style={{ width, height: "100%", zIndex: above ? 1 : 0 }}
    >
      {children}
    </View>
  )
}

/** From here on, a paper on its way out hurries a bit, as a part of the width. */
const HURRY = 0.92

/**
 * A paper on a page. Its torn sides stand out over the page, so it goes a bit farther than
 * the page does. Otherwise they would stay in sight on the next one.
 */
function Loose({
  place,
  width,
  offset,
  children,
}: {
  place: number
  width: number
  offset: SharedValue<number>
  children: ReactNode
}) {
  const farther = useAnimatedStyle(() => {
    const away = offset.value / width - place
    const by = interpolate(away, [-1, -HURRY, HURRY, 1], [EDGE, 0, 0, -EDGE], Extrapolation.CLAMP)
    return { transform: [{ translateX: by }] }
  })
  return <Animated.View style={[styles.loose, farther]}>{children}</Animated.View>
}

/** The sea stands for someone who doesn't show their photos, or has none. */
function NoPhotos({ person: { hidesPhotos } }: { person: FeedPerson }) {
  const texts = useTexts()
  return (
    <>
      <Scene name="shore" />
      {hidesPhotos && (
        <View
          style={{
            position: "absolute",
            bottom: 62,
            alignSelf: "center",
            paddingVertical: 7,
            paddingHorizontal: 14,
            borderRadius: 14,
            backgroundColor: colors.label,
          }}
        >
          <Text look="label" color={colors.white} style={{ fontSize: 14, lineHeight: 19 }}>
            {texts.feed.photosLater}
          </Text>
        </View>
      )}
    </>
  )
}

/** All of a photo can be pressed: to see it, or to go on. */
function PhotoButton({
  label,
  hidden,
  upTo = 1,
  onPress,
}: {
  label: string
  hidden: boolean
  /** How much of the page shows the photo. The words on this button stand in its middle. */
  upTo?: number
  onPress: () => void
}) {
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hidden ? `${label}, ${texts.feed.tapToSee}` : label}
      onPress={onPress}
      style={StyleSheet.absoluteFill}
    >
      {hidden && (
        <View style={{ height: `${upTo * 88}%`, alignItems: "center", justifyContent: "center" }}>
          <Paper
            surface="paper"
            seed={11}
            tilt={-1}
            style={{ paddingVertical: 14, paddingHorizontal: 24 }}
          >
            <Text look="label">{texts.feed.tapToSee}</Text>
          </Paper>
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  below: { position: "absolute", left: 0, right: 0, bottom: -2, height: EDGE },
  loose: { position: "absolute", inset: 0, pointerEvents: "box-none" },
})
