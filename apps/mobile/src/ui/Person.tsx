import type { Photo } from "@tact/api"
import { View } from "react-native"
import Svg, { Path } from "react-native-svg"
import { Breathing } from "./Loading.tsx"
import { Frame } from "./Paper.tsx"
import { PhotoView } from "./PhotoView.tsx"
import { Scene } from "./Scene.tsx"
import { colors } from "./theme.ts"

const NOBODY =
  "M27 50 Q25 24 47 23 Q69 24 67 50 Q66 66 56 72 L57 82 Q80 86 84 114 H10 Q14 86 37 82 L38 72 Q28 66 27 50 Z"

/** Somebody without a face. */
export const Nobody = ({ color }: { color: string }) => (
  <Svg width="100%" height="100%" viewBox="0 0 94 114" preserveAspectRatio="xMidYMax slice">
    <Path d={NOBODY} fill={color} />
  </Svg>
)

/** The first ones in a list, so that they don't look like one that is repeated. */
const GROUNDS = ["#F2D3C2", "#DDE8E0", "#DFE3DE"] as const

/** Cut from paper, while we don't know yet who it is. It breathes until then. */
const Blank = ({ at }: { at: number }) => (
  <Breathing after={at * 300} style={{ flex: 1, backgroundColor: GROUNDS[at % 3] }}>
    <Nobody color={colors.paper} />
  </Breathing>
)

interface PersonProps {
  readonly photo?: Photo | null | undefined
  /** We don't know yet whether there is a photo. */
  readonly loading?: boolean
  /** Its place in a list. */
  readonly at?: number
}

/** The photo itself, or the sea for someone who has none or doesn't show it. */
const Picture = ({ photo, loading = false, at = 0 }: PersonProps) =>
  photo ? (
    <PhotoView photo={photo} hidden={photo.state === "blurred"} blurring={12} />
  ) : loading ? (
    <Blank at={at} />
  ) : (
    <Scene name="shore" position="top" />
  )

/** Someone's photo on torn paper, in a list. */
export const PersonPhoto = ({
  width,
  height,
  border,
  ...person
}: PersonProps & { width: number; height: number; border?: number }) => (
  <Frame
    seed={(person.at ?? 0) * 3 + 2}
    tilt={(person.at ?? 0) % 2 === 0 ? -2 : 1.5}
    {...(border !== undefined && { border })}
    style={{ width, height, flexShrink: 0 }}
  >
    <Picture {...person} />
  </Frame>
)

/** The same in a circle, over a chat. */
export const RoundPhoto = ({ size, ...person }: PersonProps & { size: number }) => (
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
      <Picture {...person} />
    </View>
  </View>
)
