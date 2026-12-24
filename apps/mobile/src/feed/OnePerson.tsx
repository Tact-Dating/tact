import type { ComponentProps } from "react"
import { View } from "react-native"
import { GestureDetector } from "react-native-gesture-handler"
import { PersonPages } from "./PersonPages.tsx"
import { useSwipeGesture, useSwipes } from "./swiping.ts"

const nowhere = () => {
  "worklet"
  return 0
}
/** There is nobody above or below. */
const ALONE = { offsetOf: nowhere, closest: nowhere, same: nowhere }
const nothing = () => undefined

/** One person outside of the feed. Only their pages move. */
export function OnePerson(
  props: Omit<ComponentProps<typeof PersonPages>, "people" | "slot" | "sideways">,
) {
  const { gesture, sideways } = useSwipeGesture(useSwipes(0, ALONE, nothing))
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={{ flex: 1 }}>
        <PersonPages {...props} slot={0} sideways={sideways} />
      </View>
    </GestureDetector>
  )
}
