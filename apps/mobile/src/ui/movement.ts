import { Easing } from "react-native"

/** How a screen comes in from the right, the same way as the router's own. */
export const SLIDE = {
  duration: 420,
  easing: Easing.bezier(0.32, 0.72, 0, 1),
  useNativeDriver: true,
}
/** Instead of that, for people who turned movement off. */
export const FADE = { duration: 200, easing: Easing.linear, useNativeDriver: true }

/** How far the lower screen moves, as a part of the width. */
export const UNDER = 0.3
