import { StatusBar } from "expo-status-bar"
import { createContext, type ReactNode, useContext } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "./icons.tsx"
import { colors, litColors } from "./theme.ts"

/** What every screen inside shows at the top right, next to the way back. */
export const ScreenCorner = createContext<ReactNode>(null)

/** How far someone is in a row of steps. */
export interface Progress {
  readonly step: number
  readonly all: number
}

function ProgressDots({ step, all }: Progress) {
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
            maxWidth: 42,
            height: 4,
            borderRadius: 2,
            backgroundColor: at < step ? colors.text : colors.choiceLine,
          }}
        />
      ))}
    </View>
  )
}

/**
 * One step on its own screen: content at the top and in the middle, the way
 * forward at the bottom. On a small phone it scrolls instead of being cut off.
 */
export function Screen({
  lit = false,
  background = lit ? litColors.ground : colors.ground,
  behind,
  progress,
  onBack,
  children,
}: {
  /** White, to light up a face for the camera. What stands on it needs `litColors.text`. */
  lit?: boolean
  background?: string
  /** A picture that fills the whole screen behind the content. */
  behind?: ReactNode
  progress?: Progress | undefined
  onBack?: (() => void) | undefined
  children: ReactNode
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const corner = useContext(ScreenCorner)
  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      {lit && <StatusBar style="dark" />}
      {behind}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          alwaysBounceVertical={false}
          contentContainerStyle={{
            flexGrow: 1,
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            paddingTop: insets.top + (onBack || corner || progress ? 8 : 24),
            paddingBottom: Math.max(insets.bottom + 8, 28),
            paddingHorizontal: 24,
          }}
        >
          {(onBack || corner || progress) && (
            <View style={{ flexDirection: "row", minHeight: 44 }}>
              {progress && <ProgressDots {...progress} />}
              {onBack && (
                <BackButton
                  label={texts.common.back}
                  onPress={onBack}
                  color={lit ? litColors.text : colors.text}
                />
              )}
              <View style={{ marginLeft: "auto", marginRight: -8 }}>{corner}</View>
            </View>
          )}
          <View style={{ flex: 1, justifyContent: "space-between", gap: 24, marginTop: 8 }}>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
