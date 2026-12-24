import { useImperativeHandle, useState } from "react"
import { Image, StyleSheet } from "react-native"
import type { PhotoSourceProps } from "../chat/PhotoCamera.tsx"

const SIZE = { front: [900, 1200], back: [1200, 900] } as const

/** Stands in for the camera in a browser: it sees a drawn evening, or a drawn morning. */
export function TestCamera({ ref, facing }: PhotoSourceProps) {
  const [picture] = useState(() => ({ front: draw("front"), back: draw("back") }))
  useImperativeHandle(ref, () => ({ take: async () => picture[facing] }), [facing, picture])
  return (
    <Image source={{ uri: picture[facing] }} resizeMode="cover" style={StyleSheet.absoluteFill} />
  )
}

export const draw = (facing: "front" | "back") => {
  const canvas = document.createElement("canvas")
  const [width, height] = SIZE[facing]
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (context === null) return ""
  const sky = context.createLinearGradient(0, 0, 0, height)
  const [top, bottom] = facing === "front" ? ["#2B3A67", "#E58A9C"] : ["#E3B77E", "#F6E7CB"]
  sky.addColorStop(0, top)
  sky.addColorStop(1, bottom)
  context.fillStyle = sky
  context.fillRect(0, 0, width, height)
  context.fillStyle = "#FFF8EE"
  context.beginPath()
  context.arc(width * 0.7, height * 0.3, 70, 0, 7)
  context.fill()
  context.fillStyle = "#3A2B2F"
  context.beginPath()
  context.ellipse(width * 0.4, height * 1.05, width * 0.8, height * 0.35, 0, 0, 7)
  context.fill()
  return canvas.toDataURL("image/jpeg", 0.9)
}
