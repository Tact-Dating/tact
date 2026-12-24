import { Asset } from "expo-asset"
import { useEffect, useRef, useState } from "react"
import { Image, StyleSheet } from "react-native"
import type { ClipSourceProps } from "../chat/ClipSource.tsx"
import { draw } from "./TestCamera.tsx"

/** Drawn and hummed by a program. Browsers can play both. */
const files = {
  voice: Asset.fromModule(require("./test-voice.m4a")).uri,
  circle: Asset.fromModule(require("./test-circle.mp4")).uri,
}

/** Behaves like a recorder, and always hands over the same file. */
const usePretended = (kind: keyof typeof files, props: ClipSourceProps) => {
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })
  useEffect(() => {
    let beats = 0
    const begin = setTimeout(() => latest.current.onStarted(), 150)
    const timer = setInterval(() => {
      beats++
      latest.current.onLevel(Math.abs(Math.sin(beats * 0.9) * Math.cos(beats * 0.23)))
    }, 100)
    return () => {
      clearTimeout(begin)
      clearInterval(timer)
    }
  }, [])
  useEffect(() => {
    if (props.stop) latest.current.onDone(files[kind])
  }, [props.stop, kind])
}

/** Stands in for the microphone in a browser. */
export function TestVoice(props: ClipSourceProps) {
  usePretended("voice", props)
  return null
}

/** Stands in for the camera that films a round video. */
export function TestCircle(props: ClipSourceProps) {
  usePretended("circle", props)
  const [picture] = useState(() => ({ front: draw("front"), back: draw("back") }))
  return (
    <Image
      source={{ uri: picture[props.facing] }}
      resizeMode="cover"
      style={StyleSheet.absoluteFill}
    />
  )
}
