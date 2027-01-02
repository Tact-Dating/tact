import { useEffect, useMemo, useRef, useState } from "react"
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
import { notice } from "../errors/notice.ts"
import { forgetFile } from "../video/sendVideo.ts"
import type { ClipSourceProps } from "./ClipSource.tsx"
import { longest } from "./recording.ts"

/** Films a round video. The film itself is upright, and only its middle is shown. */
export function CircleCamera({
  stop,
  facing,
  lamp = false,
  onStarted,
  onDone,
  onTrouble,
}: ClipSourceProps) {
  const camera = useCameraPermission()
  const microphone = useMicrophonePermission()
  const device = useCameraDevice(facing)
  const output = useVideoOutput({
    // A minute of this has to stay under `MAX_CLIP_BYTES`.
    targetResolution: CommonResolutions.VGA_16_9,
    targetBitRate: 1_400_000,
    enableAudio: true,
    fileType: "mp4",
    // Without it, turning the camera round would end the film.
    enablePersistentRecorder: true,
  })
  const outputs = useMemo(() => [output], [output])
  const [ready, setReady] = useState(false)
  const latest = useRef({ onStarted, onDone, onTrouble })
  useEffect(() => {
    latest.current = { onStarted, onDone, onTrouble }
  })

  const missing = [camera, microphone].filter((each) => !each.hasPermission)
  const allowed = missing.length === 0
  const asking = useRef(false)
  useEffect(() => {
    if (allowed || asking.current) return
    asking.current = true
    if (missing.some((each) => !each.canRequestPermission)) {
      return latest.current.onTrouble("notAllowed")
    }
    const ask = async () => {
      // One question after the other, because phones show only one at a time.
      for (const each of missing) await each.requestPermission()
      latest.current.onTrouble("asked")
    }
    ask().catch(() => latest.current.onTrouble("broken"))
  })

  const recorder = useRef<Recorder | null>(null)
  useEffect(() => {
    if (!ready) return
    let left = false
    const fail = (error: unknown) => {
      notice("Filming failed", error)
      if (!left) latest.current.onTrouble("broken")
    }
    const start = async () => {
      const made = await output.createRecorder({ maxDuration: longest("circle") })
      if (left) return
      recorder.current = made
      await made.startRecording((path) => {
        const uri = `file://${path}`
        if (left) forgetFile(uri)
        else latest.current.onDone(uri)
      }, fail)
      if (left) return made.stopRecording()
      latest.current.onStarted()
    }
    start().catch(fail)
    return () => {
      left = true
      if (recorder.current?.isRecording) recorder.current.stopRecording().catch(fail)
    }
  }, [ready, output])

  useEffect(() => {
    if (!stop) return
    recorder.current?.stopRecording().catch((error: unknown) => {
      notice("Filming failed", error)
      latest.current.onTrouble("broken")
    })
  }, [stop])

  if (!allowed || device === undefined) return null
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive
      outputs={outputs}
      implementationMode="compatible"
      {...(device.hasTorch && { torchMode: lamp ? "on" : "off" })}
      onStarted={() => setReady(true)}
      onError={(error) => {
        notice("The camera failed", error)
        latest.current.onTrouble("broken")
      }}
    />
  )
}
