import { useCallback, useEffect, useRef, useState } from "react"
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  useWindowDimensions,
  View,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Clock } from "../ui/Clock.tsx"
import { Paper, TornEdge } from "../ui/Paper.tsx"
import { Scene, type SceneName } from "../ui/Scene.tsx"
import { BACK_TOP, bottomSpace } from "../ui/space.ts"
import { On, useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, type SurfaceName } from "../ui/theme.ts"
import { useReducedMotion } from "../ui/useReducedMotion.ts"
import { useBack } from "../useBack.ts"

interface Page {
  readonly name: "dates" | "goodbye" | "showUp"
  readonly scene: SceneName
  readonly surface: SurfaceName
}

const PAGES: ReadonlyArray<Page> = [
  { name: "dates", scene: "cafe", surface: "brick" },
  { name: "goodbye", scene: "farewell", surface: "night" },
  { name: "showUp", scene: "emptyChair", surface: "brick" },
]

const BUTTON = 56
/** The least space between the words and the button. */
const GAP = 24
/** So the torn edge stays in one place from page to page, as long as the words fit. */
const WORDS = 346

/**
 * What sets Tact apart, for someone new. They swipe or press the button, and nothing moves
 * by itself. The settings show the same pages again.
 */
export function WelcomePages({
  leave,
  end,
  onBack,
  onDone,
}: {
  /** Says how to get out before the last page. */
  leave: string
  /** Is on the button of the last page. */
  end: string
  /** From the first page, with Android's back button. */
  onBack: () => void
  onDone: () => void
}) {
  const texts = useTexts()
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const still = useReducedMotion()
  const scroller = useRef<ScrollViewInstance>(null)
  const [at, setAt] = useState(0)
  const isLast = at === PAGES.length - 1

  const goTo = useCallback(
    (page: number) => scroller.current?.scrollTo({ x: page * width, animated: !still }),
    [width, still],
  )
  useBack(useCallback(() => (at === 0 ? onBack() : goTo(at - 1)), [at, onBack, goTo]))

  // The button keeps the focus of a screen reader, so nothing else says that the page is new.
  const said = useRef(0)
  useEffect(() => {
    const page = PAGES[at]
    if (page === undefined || said.current === at) return
    said.current = at
    const { title, text } = texts.pages[page.name]
    AccessibilityInfo.announceForAccessibility(`${title} ${text}`)
  }, [at, texts])

  return (
    <View style={{ flex: 1, backgroundColor: colors.pine }}>
      <Clock color="light" />
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          const page = Math.round(nativeEvent.contentOffset.x / width)
          setAt(Math.min(Math.max(page, 0), PAGES.length - 1))
        }}
        style={{ flex: 1 }}
        // In a browser, the pages would only be as high as their words without the two heights.
        contentContainerStyle={{ height: "100%" }}
      >
        {PAGES.map((page, index) => (
          <View
            key={page.name}
            accessibilityElementsHidden={index !== at}
            importantForAccessibility={index === at ? "auto" : "no-hide-descendants"}
            aria-hidden={index !== at}
            style={{ width, height: "100%" }}
          >
            <On surface={page.surface}>
              <PageView scene={page.scene} {...texts.pages[page.name]} />
            </On>
          </View>
        ))}
      </ScrollView>
      <View
        style={{
          position: "absolute",
          bottom: bottomSpace(insets),
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
          paddingHorizontal: 24,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          pointerEvents: "box-none",
        }}
      >
        <View style={{ flexDirection: "row", marginLeft: -7 }}>
          {PAGES.map(({ name }, index) => (
            <Dot
              key={name}
              label={texts.pages.place(index + 1, PAGES.length)}
              isHere={index === at}
              tilt={index % 2 === 0 ? -3 : 3}
              onPress={() => goTo(index)}
            />
          ))}
        </View>
        <MainButton
          label={isLast ? end : texts.pages.next}
          onPress={() => (isLast ? onDone() : goTo(at + 1))}
          style={{ minWidth: 132, flexShrink: 1 }}
        />
      </View>
      {!isLast && (
        <Pressable
          accessibilityRole="button"
          onPress={onDone}
          style={({ pressed }) => ({
            position: "absolute",
            top: insets.top + BACK_TOP,
            right: 16,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Paper
            surface="paper"
            seed={8}
            tilt={1.5}
            style={{ minHeight: 44, paddingHorizontal: 18, justifyContent: "center" }}
          >
            <Text look="label" style={{ position: "relative" }}>
              {leave}
            </Text>
          </Paper>
        </Pressable>
      )}
    </View>
  )
}

function PageView({ scene, title, text }: { scene: SceneName; title: string; text: string }) {
  const { ground } = useSurface()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const controls = BUTTON + bottomSpace(insets)
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <View style={{ flex: 1, overflow: "hidden" }}>
        <Scene name={scene} position="bottom" />
      </View>
      <View
        style={{
          minHeight: height < 700 ? 0 : WORDS,
          backgroundColor: ground,
          paddingTop: 20,
          paddingBottom: controls + GAP,
        }}
      >
        <TornEdge style={{ top: -10 }} />
        <View style={{ width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 24 }}>
          <Text look={width < 360 ? "step" : "title"} accessibilityRole="header">
            {title}
          </Text>
          <Text look="lead" color="soft" style={{ marginTop: 14 }}>
            {text}
          </Text>
        </View>
      </View>
    </View>
  )
}

/** A scrap of paper for each page. The one of this page is longer and yellow. */
function Dot({
  label,
  isHere,
  tilt,
  onPress,
}: {
  label: string
  isHere: boolean
  tilt: number
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isHere }}
      aria-current={isHere ? "page" : undefined}
      onPress={onPress}
      style={{ height: 44, paddingHorizontal: 7, justifyContent: "center" }}
    >
      <View
        style={{
          width: isHere ? 26 : 10,
          height: 10,
          backgroundColor: isHere ? colors.butter : "rgba(251,246,234,0.5)",
          transform: [{ rotate: `${tilt}deg` }],
        }}
      />
    </Pressable>
  )
}
