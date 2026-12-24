import { VIDEO_SECONDS } from "@tact/api"
import { useEffect, useMemo, useRef } from "react"
import { StyleSheet } from "react-native"
import {
  Camera,
  CommonResolutions,
  type Recorder,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
  useVideoOutput,
} from "react-native-vision-camera"

export type FilmTrouble = "notAllowed" | "broken"

export interface FilmSourceProps {
  /** Starts filming when it becomes true, and stops when it becomes false. */
  readonly filming: boolean
  readonly onFilmed: (uri: string) => void
  /** null once the trouble is over. */
  readonly onTrouble: (trouble: FilmTrouble | null) => void
}

/** The front camera with sound. */
export function FilmCamera({ filming, onFilmed, onTrouble }: FilmSourceProps) {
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

  useEffect(() => {
    if (!filming) return
    let recorder: Recorder | null = null
    let left = false
    const fail = (error: unknown) => {
      console.warn("Filming failed", error)
      latest.current.onTrouble("broken")
    }
    const start = async () => {
      recorder = await output.createRecorder({ maxDuration: VIDEO_SECONDS.filmed })
      if (left) return
      await recorder.startRecording((path) => latest.current.onFilmed(`file://${path}`), fail)
      if (left) await recorder.stopRecording()
    }
    start().catch(fail)
    return () => {
      left = true
      if (recorder?.isRecording) recorder.stopRecording().catch(fail)
    }
  }, [filming, output])

  if (missing || device === undefined) return null
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive
      outputs={outputs}
      implementationMode="compatible"
      onError={(error) => {
        console.warn("The camera failed", error)
        latest.current.onTrouble("broken")
      }}
    />
  )
}
