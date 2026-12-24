import { View } from "react-native"
import { Frame } from "./Paper.tsx"
import { Scene } from "./Scene.tsx"
import { colors } from "./theme.ts"

/** Stands for the app itself where a person would have their photo. */
export const TactPhoto = ({
  width,
  height,
  at = 0,
}: {
  width: number
  height: number
  at?: number
}) => (
  <Frame seed={at + 31} tilt={at % 2 === 0 ? -1.5 : 1.5} style={{ width, height, flexShrink: 0 }}>
    <Scene name="tact" />
  </Frame>
)

export const RoundTact = ({ size }: { size: number }) => (
  <View
    style={{
      width: size,
      height: size,
      padding: 2,
      borderRadius: size / 2,
      backgroundColor: colors.butter,
    }}
  >
    <View style={{ flex: 1, borderRadius: size / 2, overflow: "hidden" }}>
      <Scene name="tact" />
    </View>
  </View>
)
