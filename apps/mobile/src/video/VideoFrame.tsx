import type { ReactNode } from "react"
import { useWindowDimensions } from "react-native"
import { Frame } from "../ui/Paper.tsx"

/** The torn paper around the camera, and around what it filmed. */
export function VideoFrame({
  lit = false,
  children,
}: {
  /** Leaves more of the bright screen around it. */
  lit?: boolean
  children: ReactNode
}) {
  const { height } = useWindowDimensions()
  return (
    <Frame
      seed={4}
      style={{
        flex: 1,
        minHeight: Math.min(260, height * 0.4),
        marginTop: lit ? 40 : 18,
        marginBottom: lit ? 40 : 0,
        marginHorizontal: lit ? 34 : 0,
      }}
    >
      {children}
    </Frame>
  )
}
