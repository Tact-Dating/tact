import { type Ref, useEffect, useImperativeHandle, useMemo, useRef } from "react"
import { StyleSheet } from "react-native"
import {
  Camera,
  CommonResolutions,
  useCameraDevice,
  useCameraPermission,
  usePhotoOutput,
} from "react-native-vision-camera"
import { notice } from "../errors/notice.ts"
import type { FilmTrouble } from "../video/FilmCamera.tsx"

export interface Shutter {
  /** Takes a photo and says in which file it is. */
  readonly take: () => Promise<string>
}

export interface PhotoSourceProps {
  readonly ref: Ref<Shutter>
  readonly facing: "front" | "back"
  /** Turns on the lamp next to the camera, if it has one. */
  readonly lamp: boolean
  /** null once the trouble is over. */
  readonly onTrouble: (trouble: FilmTrouble | null) => void
}

/** What the camera sees. */
export function PhotoCamera({ ref, facing, lamp, onTrouble }: PhotoSourceProps) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission()
  const device = useCameraDevice(facing)
  const output = usePhotoOutput({
    targetResolution: CommonResolutions.FHD_4_3,
    containerFormat: "jpeg",
  })
  const outputs = useMemo(() => [output], [output])
  const latest = useRef(onTrouble)
  useEffect(() => {
    latest.current = onTrouble
  })

  useEffect(() => {
    if (hasPermission) latest.current(null)
    else if (canRequestPermission) void requestPermission()
    else latest.current("notAllowed")
  }, [hasPermission, canRequestPermission, requestPermission])

  useImperativeHandle(
    ref,
    () => ({
      take: async () => {
        const photo = await output.capturePhoto({}, {})
        try {
          return `file://${await photo.saveToTemporaryFileAsync()}`
        } finally {
          photo.dispose()
        }
      },
    }),
    [output],
  )

  if (!hasPermission || device === undefined) return null
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive
      outputs={outputs}
      implementationMode="compatible"
      {...(device.hasTorch && { torchMode: lamp ? "on" : "off" })}
      onError={(error) => {
        notice("The camera failed", error)
        latest.current("broken")
      }}
    />
  )
}
