import type { FeedPerson, Photo, Taste } from "@tact/api"
import { memo, type ReactNode, useMemo, useRef, useState } from "react"
import {
  Animated,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native"
import { tasteDrawings } from "../profile/drawings.ts"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Drawing } from "../ui/Drawing.tsx"
import { Eye, FilterButton, Heart } from "../ui/icons.tsx"
import { PortraitLines } from "../ui/Portrait.tsx"
import { Shade } from "../ui/Shade.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, lookColors } from "../ui/theme.ts"
import { Details } from "./Details.tsx"
import { PersonVideo } from "./PersonVideo.tsx"

/** What stays free on the right, for the heart. */
const HEART_ROOM = 58 + 14

interface PersonPagesProps {
  readonly person: FeedPerson
  readonly ownTastes: ReadonlyArray<Taste>
  readonly width: number
  readonly height: number
  /** The phone's own bar above. */
  readonly inset: number
  readonly liked: boolean
  /** On the screen, with nothing over them. */
  readonly active: boolean
  readonly onLike: (person: FeedPerson) => void
  readonly onFilters: () => void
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
  ownTastes,
  width,
  height,
  inset,
  liked,
  active,
  onLike,
  onFilters,
  note,
}: PersonPagesProps) {
  const texts = useTexts()
  const { photos, video, details, age, online } = person
  const [page, setPage] = useState(0)
  const [seen, setSeen] = useState<ReadonlyArray<Photo["id"]>>([])
  const scroller = useRef<ScrollViewInstance>(null)
  // The first and the last page are there twice, so that the circle has no end.
  const count = (photos.length === 0 ? 1 : photos.length + 1) + (video ? 1 : 0) + 1
  const [moved] = useState(() => new Animated.Value(width))

  const goTo = (place: number, animated: boolean) =>
    scroller.current?.scrollTo({ x: place * width, animated })
  const settle = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const place = nativeEvent.contentOffset.x / width
    if (place <= 0.01) goTo(count, false)
    else if (place >= count + 0.99) goTo(1, false)
    setPage((Math.round(place) - 1 + count) % count)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: `settle` changes with the size and the number of pages only
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: moved } } }], {
        useNativeDriver: Platform.OS !== "web",
        listener: settle,
      }),
    [moved, width, count],
  )

  const top = inset + 8
  const about = [
    String(age),
    ...(person.distance === null ? [] : [texts.feed.away(person.distance)]),
    ...(online ? [texts.feed.online] : []),
  ].join(", ")
  const shared = details.tastes.find((taste) => ownTastes.includes(taste))
  const isHidden = (photo: Pick<Photo, "id" | "state">) =>
    photo.state === "blurred" && !seen.includes(photo.id)
  const press = (photo: Pick<Photo, "id" | "state"> | undefined, place: number) =>
    photo && isHidden(photo) ? setSeen([...seen, photo.id]) : goTo(place + 1, true)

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
      <View style={{ minHeight: 58, justifyContent: "center", paddingRight: HEART_ROOM }}>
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
    <View style={{ minHeight: 58, justifyContent: "center", paddingRight: HEART_ROOM }}>
      <Text look="label" style={{ fontSize: 15 }}>
        {about}
      </Text>
    </View>
  )
  // The video comes right before the details, and the row starts with a copy.
  const videoPlace = count - 1

  /** `place` is where the page is in the row, which starts with a copy of the last one. */
  const first = (place: number) => {
    const main = photos[0]
    const copy = place !== 1
    // While the words leave, the photo stays where it is and grows a little.
    const still = copy
      ? null
      : {
          transform: [
            {
              translateX: moved.interpolate({
                inputRange: [width, width * 2],
                outputRange: [0, width],
                extrapolate: "clamp",
              }),
            },
            {
              scale: moved.interpolate({
                inputRange: [width, width * 2],
                outputRange: [1, 1.08],
                extrapolate: "clamp",
              }),
            },
          ],
        }
    return (
      <Page key={place} width={width} hidden={copy || page !== 0}>
        {main ? (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, still]}>
              <Picture photo={main} hidden={isHidden(main)} />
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
          onPress={() => press(main, place)}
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
      <Animated.ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        contentOffset={{ x: width, y: 0 }}
        // A browser doesn't know where to start.
        onLayout={() => Platform.OS === "web" && goTo(1, false)}
        onScroll={onScroll}
      >
        {last(0)}
        {first(1)}
        {photos.map((photo, at) => (
          <Page key={photo.id} width={width} hidden={page !== at + 1}>
            {/* The photo of the first page still shows here. */}
            {at > 0 && <Picture photo={photo} hidden={isHidden(photo)} />}
            <Shade edge="bottom" height={190} />
            <PhotoButton
              label={texts.photos.one(at + 1)}
              hidden={isHidden(photo)}
              onPress={() => press(photo, at + 2)}
            />
            <Words>{inShort}</Words>
          </Page>
        ))}
        {video && (
          <Page key={video.id} width={width} hidden={page !== count - 2}>
            {isHidden(video) ? (
              <PhotoButton
                label={texts.feed.video}
                hidden
                onPress={() => press(video, videoPlace)}
              />
            ) : (
              // Phones can play only a few videos at once, so the others are not even loaded.
              active &&
              page === count - 2 && (
                <PersonVideo video={video} onPress={() => press(video, videoPlace)}>
                  <Shade edge="bottom" height={340} />
                </PersonVideo>
              )
            )}
            <Words>{inShort}</Words>
          </Page>
        )}
        {last(count)}
        {first(count + 1)}
      </Animated.ScrollView>

      {page < count - 1 && photos.length > 0 && <Shade edge="top" height={top + 90} />}
      <View
        style={{
          position: "absolute",
          top,
          left: 24,
          right: 24,
          height: 44,
          alignItems: "flex-start",
          pointerEvents: "box-none",
        }}
      >
        <View
          accessible
          accessibilityLabel={texts.feed.page(page + 1, count)}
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
        <FilterButton label={texts.filters.open} onPress={onFilters} />
      </View>
      {page === 0 && note}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={liked ? texts.feed.liked : texts.feed.like}
        accessibilityState={{ disabled: liked }}
        disabled={liked}
        onPress={() => onLike(person)}
        style={({ pressed }) => ({
          position: "absolute",
          right: 22,
          bottom: 14,
          width: 58,
          height: 58,
          borderRadius: 29,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: liked ? colors.burgundy : colors.white,
          transform: [{ scale: pressed ? 0.92 : 1 }],
        })}
      >
        <Heart color={liked ? colors.text : colors.burgundy} />
      </Pressable>
    </View>
  )
})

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

function Picture({ photo, hidden }: { photo: Photo; hidden: boolean }) {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Image
        accessible={false}
        source={{ uri: `${SERVER_URL}${photo.path}` }}
        resizeMode="cover"
        blurRadius={hidden ? 30 : 0}
        // Blurring leaves a lighter edge, which goes outside of the screen.
        style={{ position: "absolute", inset: hidden ? -40 : 0 }}
      />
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
