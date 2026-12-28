import type { PhotoState } from "@tact/api"
import { type ReactNode, useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import Animated, { FadeIn, FadeOut } from "react-native-reanimated"
import { Appear } from "../ui/Appear.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Tick } from "../ui/icons.tsx"
import { colors } from "../ui/theme.ts"

/** So nothing about a photo changes from one moment to the next. */
export const GENTLY = { transitionProperty: "opacity", transitionDuration: 280 } as const

/** The line has to fill up first, and a check that is over at once needs no words. */
const BEGINS_AFTER = 400
/** How long the tick stays once a photo is through. */
const TICK_FOR = 1_600

export type Check = "none" | "checking" | "passed"

/** Whether the photo is being checked right now, or has just passed in front of our eyes. */
export const useCheck = (state: PhotoState | null, sent: number | null | undefined): Check => {
  const isSent = state === null && sent === 1
  const [isLong, setIsLong] = useState(false)
  useEffect(() => {
    if (!isSent) return
    const timer = setTimeout(() => setIsLong(true), BEGINS_AFTER)
    return () => clearTimeout(timer)
  }, [isSent])
  const checking = state === "checking" || (isSent && isLong)

  const [was, setWas] = useState(checking)
  const [passed, setPassed] = useState(false)
  if (was !== checking) {
    setWas(checking)
    setPassed(was && (state === "shown" || state === "blurred"))
  }
  useEffect(() => {
    if (!passed) return
    const timer = setTimeout(() => setPassed(false), TICK_FOR)
    return () => clearTimeout(timer)
  }, [passed])
  return checking ? "checking" : passed ? "passed" : "none"
}

/**
 * Lies over a photo: a line that shows how much of it is sent, then runs round while it is
 * checked, and a tick when it is through.
 */
export function CheckLines({ check, sent }: { check: Check; sent: number | null | undefined }) {
  const isSending = check === "none" && sent != null
  return (
    <>
      <Over shown={isSending}>
        <EdgeLine radius={0} thickness={5} color={colors.butter} done={sent ?? 1} />
      </Over>
      {/* Mounted only while it runs, because it would go on unseen. */}
      {check === "checking" && (
        <Animated.View
          entering={FadeIn.duration(280)}
          exiting={FadeOut.duration(280)}
          style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
        >
          <EdgeLine radius={0} thickness={5} color={colors.butter} />
        </Animated.View>
      )}
      <Over shown={check === "passed"}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          {check === "passed" && (
            <Appear
              scale={0.5}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.butter,
              }}
            >
              <Tick size={24} color={colors.ink} />
            </Appear>
          )}
        </View>
      </Over>
    </>
  )
}

const Over = ({ shown, children }: { shown: boolean; children: ReactNode }) => (
  <Animated.View
    style={[StyleSheet.absoluteFill, GENTLY, { pointerEvents: "none", opacity: shown ? 1 : 0 }]}
  >
    {children}
  </Animated.View>
)
