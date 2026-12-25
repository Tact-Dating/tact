import { type ReactNode, useState } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import Animated, { FadeOut, ReduceMotion } from "react-native-reanimated"
import type { Loaded } from "../useLoaded.ts"
import { Appear } from "./Appear.tsx"
import { useShapes } from "./shapes.ts"
import { WhileLoading } from "./WhileLoading.tsx"

const GOES = FadeOut.duration(200).reduceMotion(ReduceMotion.Never)

/** Something from the server, or its shapes until it is there. One fades over into the other. */
export function Loads<A>({
  loaded,
  shapes,
  style,
  shapesStyle = style,
  children,
}: {
  loaded: Loaded<A>
  shapes: ReactNode
  style?: StyleProp<ViewStyle>
  shapesStyle?: StyleProp<ViewStyle>
  children: (value: A) => ReactNode
}) {
  const { value, failed } = loaded
  const [wasThere] = useState(value !== undefined)
  const waits = useShapes(value === undefined && !failed)
  if (value === undefined || waits) {
    return (
      <Animated.View key="shapes" exiting={GOES} style={shapesStyle}>
        <WhileLoading loaded={loaded}>{shapes}</WhileLoading>
      </Animated.View>
    )
  }
  return (
    <Appear key="value" still={wasThere} style={style}>
      {children(value)}
    </Appear>
  )
}
