import { createContext, type ReactNode, useContext } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { Clock } from "./Clock.tsx"
import { BackButton, PictureButton } from "./icons.tsx"
import { Glow, useLit } from "./light.tsx"
import { EDGE, Hills, TornEdge } from "./Paper.tsx"
import { Scene, type SceneName } from "./Scene.tsx"
import { On } from "./surface.tsx"
import { colors, litColors, type SurfaceName, surfaces } from "./theme.ts"

/** What every screen inside shows at the top right, next to the way back. */
export const ScreenCorner = createContext<ReactNode>(null)

/** How far someone is in a row of steps. */
export interface Progress {
  readonly step: number
  readonly all: number
}

/** Strips of paper that nobody laid out with a ruler. */
const TILTS = [-1.5, 1, -0.8, 1.4, -1]

function ProgressBars({ step, all }: Progress) {
  const texts = useTexts()
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={texts.steps.at(step, all)}
      style={{
        position: "absolute",
        left: 44,
        right: 44,
        height: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      }}
    >
      {Array.from({ length: all }, (_, at) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: they only differ in their place
          key={at}
          style={{
            flex: 1,
            maxWidth: 46,
            height: 4,
            backgroundColor: at < step ? colors.butter : colors.toCome,
            transform: [{ rotate: `${TILTS[at % TILTS.length]}deg` }],
          }}
        />
      ))}
    </View>
  )
}

interface ScreenProps {
  /** What the screen is made of. */
  surface?: SurfaceName
  /** White, to light up a face for the camera. What stands on it needs `litColors.text`. */
  lit?: boolean
  /** A picture at the top, over the whole width. The words start under it. */
  scene?: SceneName
  /** The same place for something else. It gets the height, up to the torn edge. */
  top?: (height: number) => ReactNode
  /** How high that is on a phone like in the design. A smaller phone has less of it. */
  topHeight?: number
  /** Lies behind everything, instead of the hills. */
  behind?: ReactNode
  progress?: Progress | undefined
  onBack?: (() => void) | undefined
  children: ReactNode
}

/**
 * One step on its own screen: content at the top and in the middle, the way
 * forward at the bottom. On a small phone it scrolls instead of being cut off.
 */
export function Screen({ surface = "pine", lit: glows = false, ...props }: ScreenProps) {
  const lit = useLit(glows)
  return (
    <On surface={lit ? "white" : surface}>
      <Clock color={!lit && surfaces[surface].dark ? "light" : "dark"} />
      <Page {...props} ground={surfaces[surface].ground} glows={glows} lit={lit} />
    </On>
  )
}

/** A white arrow can be read there without a button around it. */
const DARK_SCENES: ReadonlyArray<SceneName> = ["window", "lantern", "night"]

/** The height of the phone that the screens were drawn for. */
const DRAWN = 844

function Page({
  ground,
  glows,
  lit,
  scene,
  top,
  topHeight = 300,
  behind,
  progress,
  onBack,
  children,
}: Omit<ScreenProps, "surface"> & { ground: string; glows: boolean }) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const corner = useContext(ScreenCorner)
  const window = useWindowDimensions()
  const onPicture = top !== undefined || (scene !== undefined && !DARK_SCENES.includes(scene))
  const hasTop = scene !== undefined || top !== undefined
  const height = hasTop ? Math.round(topHeight * Math.min(1.1, window.height / DRAWN)) : 0
  const hasBar = onBack !== undefined || (corner !== null && !hasTop) || progress !== undefined
  // Over a picture the bar floats, so that the picture reaches up to the edge of the phone.
  const bar = hasBar && (
    <View
      style={[
        { flexDirection: "row", minHeight: 44 },
        hasTop && { position: "absolute", top: insets.top + 8, left: 20, right: 24 },
      ]}
    >
      {progress && <ProgressBars {...progress} />}
      {onBack && onPicture && (
        <PictureButton icon="back" label={texts.common.back} onPress={onBack} />
      )}
      {onBack && !onPicture && (
        <BackButton
          label={texts.common.back}
          onPress={onBack}
          {...(lit && { color: litColors.text })}
        />
      )}
      <View style={{ marginLeft: "auto", marginRight: -8 }}>{!hasTop && corner}</View>
    </View>
  )
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      {behind ?? (!hasTop && <Hills />)}
      <Glow on={glows} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          alwaysBounceVertical={false}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          {hasTop && (
            <View style={{ height, overflow: "hidden" }}>
              {scene ? (
                // The moon is close to the top.
                <Scene name={scene} position={scene === "night" ? "top" : "center"} />
              ) : (
                top?.(height)
              )}
              {/* The lantern hangs over a hill that goes on below. */}
              {scene !== "lantern" && <TornEdge style={{ bottom: -3 }} />}
            </View>
          )}
          <View
            style={{
              flex: 1,
              width: "100%",
              maxWidth: 480,
              alignSelf: "center",
              paddingTop: hasTop ? EDGE + 8 : insets.top + (hasBar ? 8 : 24),
              paddingBottom: Math.max(insets.bottom + 8, 26),
              paddingHorizontal: 24,
            }}
          >
            {!hasTop && bar}
            <View style={{ flex: 1, justifyContent: "space-between", gap: 24, marginTop: 8 }}>
              {children}
            </View>
            {/* It couldn't be read on the picture. */}
            {hasTop && corner !== null && (
              <View style={{ alignItems: "center", marginTop: 8, marginBottom: -8 }}>{corner}</View>
            )}
          </View>
          {hasTop && bar}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
