import { Image, type ImageProps } from "expo-image"
import { StyleSheet } from "react-native"

/** Made from the drawings in `drawings/scenes`, see `drawings/draw.mjs`. */
const SCENES = {
  cafe: require("../../assets/scenes/cafe.webp"),
  circles: require("../../assets/scenes/circles.webp"),
  couple: require("../../assets/scenes/couple.webp"),
  emptyChair: require("../../assets/scenes/emptyChair.webp"),
  farewell: require("../../assets/scenes/farewell.webp"),
  lantern: require("../../assets/scenes/lantern.webp"),
  night: require("../../assets/scenes/night.webp"),
  oneCup: require("../../assets/scenes/oneCup.webp"),
  park: require("../../assets/scenes/park.webp"),
  river: require("../../assets/scenes/river.webp"),
  shore: require("../../assets/scenes/shore.webp"),
  sunrise: require("../../assets/scenes/sunrise.webp"),
  tact: require("../../assets/scenes/tact.webp"),
  welcome: require("../../assets/scenes/welcome.webp"),
  window: require("../../assets/scenes/window.webp"),
} as const

export type SceneName = keyof typeof SCENES

/** A picture from cut paper that fills its place. The words next to it say everything. */
export const Scene = ({
  name,
  position = "center",
  style,
}: {
  name: SceneName
  /** Which part stays when the place has another shape. */
  position?: ImageProps["contentPosition"]
  style?: ImageProps["style"]
}) => (
  <Image
    accessible={false}
    source={SCENES[name]}
    contentFit="cover"
    contentPosition={position}
    style={[StyleSheet.absoluteFill, style]}
  />
)
