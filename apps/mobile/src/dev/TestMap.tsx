import type { Spot } from "@tact/api"
import { useEffect, useImperativeHandle, useRef, useState } from "react"
import { Pressable, View } from "react-native"
import Svg, { G, Path, Rect } from "react-native-svg"
import type { PlaceMapProps } from "../places/placeMapProps.ts"
import { HeartPin } from "../ui/icons.tsx"

/** So many points for one degree. */
const NORTH = 60_000
const EAST = 37_000

const HOUSES = [
  [20, 60],
  [96, 58],
  [30, 128],
  [250, 330],
  [310, 360],
  [230, 420],
  [330, 440],
  [120, 470],
] as const

/** Browsers have no map of ours. This one is drawn, and a tap moves it. It fills the screen. */
export function TestMap({ ref, start, onMove, pin }: PlaceMapProps) {
  const [middle, setMiddle] = useState(start.spot)
  const size = useRef({ width: 0, height: 0 })
  const show = (spot: Spot) => {
    setMiddle(spot)
    onMove?.(spot)
  }
  useImperativeHandle(ref, () => ({ show, nameAt: async () => "Riverside 12" }))
  // Real maps say it once at the start, too.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only at the start
  useEffect(() => onMove?.(start.spot), [])
  const x = Math.round((start.spot.longitude - middle.longitude) * EAST)
  const y = Math.round((middle.latitude - start.spot.latitude) * NORTH)
  return (
    <Pressable
      accessible={false}
      onLayout={({ nativeEvent }) => {
        size.current = nativeEvent.layout
      }}
      onPress={({ nativeEvent: { pageX, pageY } }) =>
        show({
          latitude: middle.latitude - (pageY - size.current.height / 2) / NORTH,
          longitude: middle.longitude + (pageX - size.current.width / 2) / EAST,
        })
      }
      style={{ position: "absolute", inset: 0, backgroundColor: "#F1E5CB" }}
    >
      <View style={{ pointerEvents: "none" }}>
        <Svg width="100%" height={620} viewBox="0 0 390 620">
          <G transform={`translate(${x % 160} ${y % 160})`}>
            <Path
              d="M-200 90H600M-200 190H600M-200 400H600M-200 520H600M80 -200V800M190 -200V800M300 -200V800"
              stroke="#FFFFFF"
              strokeWidth={9}
            />
            {HOUSES.map(([left, top]) => (
              <Rect key={left} x={left} y={top} width={40} height={36} fill="#E3CC9C" />
            ))}
            <Path
              d="M-200 400L60 330L170 230L280 190L600 60V160L300 290L200 330L90 440L-200 540Z"
              fill="#4F86A8"
              stroke="#FBF6EA"
              strokeWidth={4}
            />
          </G>
        </Svg>
      </View>
      {pin !== undefined && (
        <View
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
            transform: [{ translateX: x }, { translateY: y }],
          }}
        >
          <HeartPin />
        </View>
      )}
    </Pressable>
  )
}
