import {
  AudioQuality,
  getRecordingPermissionsAsync,
  IOSOutputFormat,
  type RecordingOptions,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio"
import { useEffect, useRef } from "react"
import { notice } from "../errors/notice.ts"
import { forgetFile } from "../video/sendVideo.ts"
import type { ClipSourceProps } from "./ClipSource.tsx"
import { loudnessOf } from "./recording.ts"

/** Clear speech, and five minutes of it are about 2.5 MB. */
const OPTIONS: RecordingOptions = {
  extension: ".m4a",
  sampleRate: 44_100,
  numberOfChannels: 1,
  bitRate: 64_000,
  isMeteringEnabled: true,
  android: { outputFormat: "mpeg4", audioEncoder: "aac" },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH },
  web: {},
}

/** While recording is allowed, iPhones play everything through the small speaker at the ear. */
const allowRecording = (allowsRecording: boolean) =>
  setAudioModeAsync({
    allowsRecording,
    playsInSilentMode: true,
    interruptionMode: allowsRecording ? "doNotMix" : "mixWithOthers",
  })

/** Records a voice message. There is nothing to see. */
export function Microphone({ stop, onStarted, onLevel, onDone, onTrouble }: ClipSourceProps) {
  const recorder = useAudioRecorder(OPTIONS)
  const latest = useRef({ onStarted, onLevel, onDone, onTrouble })
  useEffect(() => {
    latest.current = { onStarted, onLevel, onDone, onTrouble }
  })
  const recording = useRef<{ uri: string | null; done: boolean }>({ uri: null, done: false })

  useEffect(() => {
    const now = recording.current
    let left = false
    const start = async () => {
      const permission = await getRecordingPermissionsAsync()
      if (left) return
      if (!permission.granted) {
        if (!permission.canAskAgain) return latest.current.onTrouble("notAllowed")
        await requestRecordingPermissionsAsync()
        return left ? undefined : latest.current.onTrouble("asked")
      }
      await allowRecording(true)
      if (left) return
      await recorder.prepareToRecordAsync()
      now.uri = recorder.uri
      if (left) return throwAway()
      recorder.record()
      latest.current.onStarted()
    }
    const throwAway = () => {
      if (now.uri !== null && !now.done) forgetFile(now.uri)
      now.uri = null
    }
    start().catch((error: unknown) => {
      notice("Recording failed", error)
      if (!left) latest.current.onTrouble("broken")
    })
    const timer = setInterval(() => {
      if (now.uri === null) return
      const { isRecording, metering } = recorder.getStatus()
      if (isRecording && metering !== undefined) latest.current.onLevel(loudnessOf(metering))
    }, 100)
    return () => {
      left = true
      clearInterval(timer)
      // The recorder itself stops because the component is gone.
      throwAway()
      allowRecording(false).catch((error: unknown) => notice("No sound mode", error))
    }
  }, [recorder])

  useEffect(() => {
    if (!stop) return
    const now = recording.current
    const finish = async () => {
      await recorder.stop()
      if (now.uri === null) return
      now.done = true
      latest.current.onDone(now.uri)
    }
    finish().catch((error: unknown) => {
      notice("Recording failed", error)
      latest.current.onTrouble("broken")
    })
  }, [stop, recorder])

  return null
}
