import { VIDEO_SECONDS } from "@tact/api"
import { useEffect, useMemo, useRef } from "react"
import { StyleSheet } from "react-native"
import {
  Camera,
  CommonResolutions,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
  useVideoOutput,
} from "react-native-vision-camera"
import { notice } from "../errors/notice.ts"

export type FilmTrouble = "notAllowed" | "broken"

export interface FilmSourceProps {
  /** Films while there is a number, and each new number is a new film. */
  readonly take: number | null
  /** Once for every take, a moment after it ends. Without a file when filming failed. */
  readonly onFilmed: (uri: string | null, take: number) => void
  /** null once the trouble is over. */
  readonly onTrouble: (trouble: FilmTrouble | null) => void
}

/** The front camera with sound. */
export function FilmCamera({ take, onFilmed, onTrouble }: FilmSourceProps) {
  const camera = useCameraPermission()
  const microphone = useMicrophonePermission()
  const device = useCameraDevice("front")
  const output = useVideoOutput({
    targetResolution: CommonResolutions.HD_16_9,
    enableAudio: true,
    fileType: "mp4",
  })
  const outputs = useMemo(() => [output], [output])
  const latest = useRef({ onFilmed, onTrouble })
  useEffect(() => {
    latest.current = { onFilmed, onTrouble }
  })

  // One question after the other, because phones show only one at a time.
  const missing = [camera, microphone].find((each) => !each.hasPermission)
  const canAsk = missing?.canRequestPermission
  const ask = missing?.requestPermission
  useEffect(() => {
    if (ask === undefined) latest.current.onTrouble(null)
    else if (canAsk) void ask()
    else latest.current.onTrouble("notAllowed")
  }, [ask, canAsk])

  /** Until the last film is written, the camera can't begin another one. */
  const written = useRef(Promise.resolve())
  useEffect(() => {
    if (take === null) return
    let ended = false
    let stop = () => {}
    const film = async () => {
      const made = await output.createRecorder({ maxDuration: VIDEO_SECONDS.filmed })
      if (ended) return null
      const path = await new Promise<string>((resolve, reject) => {
        const begin = async () => {
          await made.startRecording(resolve, reject)
          stop = () => {
            if (made.isRecording) made.stopRecording().catch(reject)
          }
          // It ended while the camera was still getting ready.
          if (ended) stop()
        }
        begin().catch(reject)
      })
      return `file://${path}`
    }
    written.current = written.current
      .then(() => (ended ? null : film()))
      .catch((error: unknown) => {
        notice("Filming failed", error)
        return null
      })
      .then((uri) => latest.current.onFilmed(uri, take))
    return () => {
      ended = true
      stop()
    }
  }, [take, output])

  if (missing || device === undefined) return null
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive
      outputs={outputs}
      implementationMode="compatible"
      onError={(error) => {
        notice("The camera failed", error)
        latest.current.onTrouble("broken")
      }}
    />
  )
}
