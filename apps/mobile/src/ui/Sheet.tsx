import type { ReactNode } from "react"
import { Modal, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Path } from "react-native-svg"
import { LinkButton, MainButton } from "./Button.tsx"
import { Problem, Text } from "./Text.tsx"
import { colors, night } from "./theme.ts"

const PAPER = night.text
const EDGE = 10
/** Cut by hand, like all paper in Tact. No rounded corners. */
const CUT =
  "M0 2.6 L8 5 L17 0.1 L25 7.9 L33 6.6 L42 8 L50 2.1 L58 1.6 L67 0.4 L75 1.6 L83 0.2 L92 5.5 L100 2.9 V10 H0 Z"

/**
 * A piece of paper that comes up from the bottom of the screen. Everything that
 * does so stands on this one, so that it looks the same. For a plain question
 * with two answers there is `Sheet`.
 */
export function PaperSheet({
  close,
  onClose,
  children,
}: {
  /** What a tap next to the paper does, for screen readers. */
  close: string
  onClose: () => void
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityLabel={close}
          onPress={onClose}
          style={{ position: "absolute", inset: 0, backgroundColor: "rgba(6,7,12,0.72)" }}
        />
        <View
          accessibilityViewIsModal
          style={{ width: "100%", maxWidth: 480, alignSelf: "center" }}
        >
          <Svg width="100%" height={EDGE} viewBox={`0 0 100 ${EDGE}`} preserveAspectRatio="none">
            <Path d={CUT} fill={PAPER} />
          </Svg>
          <View
            style={{
              gap: 10,
              // Over the edge a little, or a thin line can show between the two.
              marginTop: -1,
              paddingTop: 20,
              paddingHorizontal: 24,
              paddingBottom: insets.bottom + 20,
              backgroundColor: PAPER,
            }}
          >
            {children}
          </View>
        </View>
      </View>
    </Modal>
  )
}

/** A question that comes up from the bottom of the screen. */
export function Sheet({
  title,
  action,
  keep,
  waiting,
  problem,
  onAction,
  onClose,
  text,
  danger = false,
}: {
  title: string
  action: string
  /** The way out, in words that say what happens then. */
  keep: string
  waiting: boolean
  problem: string | null
  onAction: () => void
  onClose: () => void
  text: string
  /** The action can't be undone, so staying is the main button. */
  danger?: boolean
}) {
  return (
    <PaperSheet close={keep} onClose={onClose}>
      <Text look="sheet" accessibilityRole="header">
        {title}
      </Text>
      <Text color={colors.soft} style={{ marginBottom: 6 }}>
        {text}
      </Text>
      <Problem text={problem} />
      {danger ? (
        <>
          <MainButton label={keep} disabled={waiting} onPress={onClose} />
          <LinkButton
            danger
            label={action}
            disabled={waiting}
            onPress={onAction}
            style={{ alignSelf: "center" }}
          />
        </>
      ) : (
        <>
          <MainButton label={action} disabled={waiting} onPress={onAction} />
          <LinkButton label={keep} onPress={onClose} style={{ alignSelf: "center" }} />
        </>
      )}
    </PaperSheet>
  )
}
