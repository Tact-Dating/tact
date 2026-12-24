import { useEffect, useMemo, useRef } from "react"
import { Platform, StyleSheet } from "react-native"
import { Camera, useCameraDevice, useCameraPermission } from "react-native-vision-camera"
import { createFaceDetectorOutput } from "react-native-vision-camera-face-detector"
import { toLook } from "./look.ts"
import type { Look } from "./moves.ts"

export type CameraTrouble = "notAllowed" | "broken"

export interface FaceSourceProps {
  readonly onLook: (look: Look) => void
  /** null once the trouble is over. */
  readonly onTrouble: (trouble: CameraTrouble | null) => void
}

/** How long a camera may take to show up before we say that it doesn't work. */
const CAMERA_WITHIN = 5_000

/**
 * The front camera, with Google's ML Kit looking at it on the phone. Pictures are
 * neither saved nor handed to our code, which only gets angles and probabilities.
 */
export function FaceCamera({ onLook, onTrouble }: FaceSourceProps) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission()
  const device = useCameraDevice("front")
  const latest = useRef({ onLook, onTrouble })
  useEffect(() => {
    latest.current = { onLook, onTrouble }
  })

  // Made once: a new one would restart the camera.
  const faces = useMemo(
    () =>
      createFaceDetectorOutput({
        cameraFacing: "front",
        performanceMode: "fast",
        runClassifications: true,
        onFacesDetected: (all) => latest.current.onLook(toLook(all, Platform.OS === "ios")),
        onError: (error) => console.warn("Looking for faces failed", error),
      }),
    [],
  )
  const outputs = useMemo(() => [faces], [faces])

  useEffect(() => {
    if (hasPermission) latest.current.onTrouble(null)
    else if (canRequestPermission) void requestPermission()
    else latest.current.onTrouble("notAllowed")
  }, [hasPermission, canRequestPermission, requestPermission])

  const missing = hasPermission && device === undefined
  useEffect(() => {
    if (!missing) return
    const timer = setTimeout(() => latest.current.onTrouble("broken"), CAMERA_WITHIN)
    return () => clearTimeout(timer)
  }, [missing])

  if (!hasPermission || device === undefined) return null
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive
      outputs={outputs}
      // The other mode ignores the round cut-out on Android.
      implementationMode="compatible"
      onError={(error) => {
        console.warn("The camera failed", error)
        latest.current.onTrouble("broken")
      }}
    />
  )
}
