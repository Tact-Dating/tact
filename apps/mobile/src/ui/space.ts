import type { EdgeInsets } from "react-native-safe-area-context"

/**
 * Where the way back is, on every screen: this far under the status bar and from the left
 * edge. It is `BACK_SIZE` wide and high.
 */
export const BACK_TOP = 8
export const BACK_LEFT = 14
export const BACK_SIZE = 44

/** What stays free under the last button or link of a screen or a sheet. */
export const bottomSpace = ({ bottom }: EdgeInsets) => Math.max(bottom + 8, 26)
