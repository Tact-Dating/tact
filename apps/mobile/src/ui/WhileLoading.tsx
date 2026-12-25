import type { ReactNode } from "react"
import { View } from "react-native"
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated"
import { useAway } from "../offline/useReach.ts"
import { useTexts } from "../texts/useTexts.ts"
import type { Loaded } from "../useLoaded.ts"
import { SlowNote, useSlow } from "./Loading.tsx"
import { SHAPES_AFTER, SHAPES_COME } from "./shapes.ts"

/** For what stands around shapes, such as the paper of a photo. It comes with them. */
export const LATE = FadeIn.delay(SHAPES_AFTER)
  .duration(SHAPES_COME)
  .reduceMotion(ReduceMotion.Never)

/**
 * In the place of something that is not there yet. The children show its shape. After a
 * while a note says that the connection is slow, and it comes alone when loading failed.
 */
export function WhileLoading({
  loaded: { failed, again },
  children,
}: {
  loaded: Pick<Loaded<unknown>, "failed" | "again">
  children?: ReactNode
}) {
  const texts = useTexts()
  const away = useAway()
  const { slow, startOver } = useSlow(!failed)
  return (
    <>
      {!failed && children !== undefined && (
        <Animated.View
          entering={LATE}
          accessible
          accessibilityLabel={texts.loading.now}
          accessibilityState={{ busy: true }}
        >
          {children}
        </Animated.View>
      )}
      {(slow || failed || away !== null) && (
        <View style={{ marginVertical: 24 }}>
          <SlowNote
            failed={failed}
            onAgain={() => {
              startOver()
              again()
            }}
          />
        </View>
      )}
    </>
  )
}
