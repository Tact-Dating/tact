import type { ReactNode } from "react"
import { useWindowDimensions, View } from "react-native"
import { colors } from "../ui/theme.ts"

/** The rounded window for the camera, and for what it filmed. */
export function VideoFrame({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions()
  return (
    <View
      style={{
        flex: 1,
        minHeight: Math.min(260, height * 0.4),
        marginTop: 18,
        borderRadius: 24,
        overflow: "hidden",
        backgroundColor: colors.field,
      }}
    >
      {children}
    </View>
  )
}
