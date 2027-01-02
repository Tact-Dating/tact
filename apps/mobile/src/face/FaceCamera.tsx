import { useEffect, useMemo, useRef } from "react"
import { Platform, StyleSheet } from "react-native"
import {
  Camera,
  CommonResolutions,
  type Photo,
  useCameraDevice,
  useCameraPermission,
  VisionCamera,
} from "react-native-vision-camera"
import { createFaceDetectorOutput } from "react-native-vision-camera-face-detector"
import { notice } from "../errors/notice.ts"
import { toLook } from "./look.ts"
import type { Look } from "./moves.ts"

export type CameraTrouble = "notAllowed" | "broken"

export interface FaceSourceProps {
  readonly onLook: (look: Look) => void
  /** null once the trouble is over. */
  readonly onTrouble: (trouble: CameraTrouble | null) => void
  /** Takes a picture each time this is another number, and only with `onPicture`. */
  readonly shot?: number | null | undefined
  /** The picture is only in memory. Whoever gets it has to dispose of it. */
  readonly onPicture?: ((picture: Photo) => void) | undefined
}

/** How long a camera may take to show up before we say that it doesn't work. */
const CAMERA_WITHIN = 5_000

/**
 * The front camera, with Google's ML Kit looking at it on the phone. Pictures are
 * neither saved nor handed to our code, which only gets angles and probabilities. The one exception
 * is comparing photos, for people who agreed to it.
 */
export function FaceCamera({ onLook, onTrouble, shot = null, onPicture }: FaceSourceProps) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission()
  const device = useCameraDevice("front")
  const latest = useRef({ onLook, onTrouble, onPicture })
  useEffect(() => {
    latest.current = { onLook, onTrouble, onPicture }
  })

  // Made once: a new one would restart the camera.
  const faces = useMemo(
    () =>
      createFaceDetectorOutput({
        cameraFacing: "front",
        performanceMode: "fast",
        runClassifications: true,
        onFacesDetected: (all) => latest.current.onLook(toLook(all, Platform.OS === "ios")),
        onError: (error) => notice("Looking for faces failed", error),
      }),
    [],
  )
  const takesPictures = onPicture !== undefined
  const pictures = useMemo(
    () =>
      takesPictures
        ? VisionCamera.createPhotoOutput({
            targetResolution: CommonResolutions.HD_4_3,
            containerFormat: "jpeg",
            quality: 0.9,
            qualityPrioritization: "balanced",
          })
        : null,
    [takesPictures],
  )
  const outputs = useMemo(() => (pictures ? [faces, pictures] : [faces]), [faces, pictures])
  useEffect(() => {
    if (pictures === null || shot === null) return
    pictures.capturePhoto({ flashMode: "off", enableShutterSound: false }, {}).then(
      (picture) => latest.current.onPicture?.(picture),
      (error: unknown) => notice("The camera took no picture", error),
    )
  }, [pictures, shot])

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
        notice("The camera failed", error)
        latest.current.onTrouble("broken")
      }}
    />
  )
}
