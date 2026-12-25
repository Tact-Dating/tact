import type { ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import { EDGE, TornEdge, TornSide } from "../ui/Paper.tsx"
import { useSurface } from "../ui/surface.tsx"

/** How high the picture is, as a part of the page. The words hide a little of it. */
export const PICTURE = 0.67
const WORDS = 0.34

/** A picture, and the words on a torn paper that lies over its lower edge. */
export function FirstPage({
  height,
  picture,
  buttons,
  children,
}: {
  height: number
  picture: ReactNode
  /** Leaves room for the two round ones. */
  buttons: boolean
  children: ReactNode
}) {
  const { ground } = useSurface()
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <View style={{ height: Math.round(height * PICTURE), overflow: "hidden" }}>{picture}</View>
      <WordsPaper height={height} buttons={buttons}>
        {children}
      </WordsPaper>
    </View>
  )
}

/** Fingers go through it to the photo behind, unless there is a button on it. */
export function WordsPaper({
  height,
  buttons,
  children,
}: {
  height: number
  buttons: boolean
  children: ReactNode
}) {
  const { ground } = useSurface()
  return (
    <View
      style={[
        styles.paper,
        {
          // A long line about oneself takes a bit more of the photo.
          minHeight: Math.round(height * WORDS),
          paddingBottom: buttons ? 112 : 32,
          backgroundColor: ground,
        },
      ]}
    >
      <TornSide side="right" />
      <TornEdge style={{ top: 1 - EDGE, right: 5 - EDGE }} />
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  paper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 18,
    paddingHorizontal: 24,
    boxShadow: "0 -4px 10px rgba(10,30,27,0.24)",
    pointerEvents: "box-none",
  },
})
