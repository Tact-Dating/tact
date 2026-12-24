import { Image, View } from "react-native"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { colors } from "./theme.ts"

/** How dark the photo gets on its way down. At the end it is the screen itself. */
const SHADE = [
  [0, 0.34],
  [0.24, 0.05],
  [0.46, 0],
  [0.74, 0.62],
  [0.91, 0.93],
  [1, 1],
] as const

/** The photo at the top of the first screens. It has no edge below, so it never looks like a panel. */
export function Photo({ height }: { height: number }) {
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", top: 0, left: 0, right: 0, height, pointerEvents: "none" }}
    >
      <Image
        source={require("../../assets/welcome.jpg")}
        resizeMode="cover"
        style={{ position: "absolute", width: "100%", height: "100%" }}
      />
      <Svg width="100%" height="100%" style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
            {SHADE.map(([offset, opacity]) => (
              <Stop key={offset} offset={offset} stopColor={colors.ground} stopOpacity={opacity} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#shade)" />
      </Svg>
    </View>
  )
}
