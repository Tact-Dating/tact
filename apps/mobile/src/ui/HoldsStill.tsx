import { createContext, type ReactNode, useContext, useLayoutEffect } from "react"
import type { View } from "react-native"
import Animated, { type AnimatedRef, useAnimatedRef } from "react-native-reanimated"

export type StillPart = AnimatedRef<View>

/** How a sheet gets to know the parts that need the finger for themselves. */
export const StillParts = createContext<((part: StillPart) => () => void) | null>(null)

/** Around a slider or a long text field: a finger that starts here never pulls the sheet down. */
export function HoldsStill({ children }: { children: ReactNode }) {
  const add = useContext(StillParts)
  const part = useAnimatedRef<View>()
  useLayoutEffect(() => add?.(part), [add, part])
  return (
    <Animated.View ref={part} collapsable={false}>
      {children}
    </Animated.View>
  )
}
