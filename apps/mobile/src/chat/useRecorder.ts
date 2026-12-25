import type { ClipKind } from "@tact/api"
import { CLIP_SECONDS } from "@tact/api"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { AppState } from "react-native"
import { forgetFile } from "../video/sendVideo.ts"
import type { ClipTrouble } from "./ClipSource.tsx"
import { barsOf, longest } from "./recording.ts"
import type { LocalClip } from "./thread.ts"

export interface Recording {
  readonly kind: ClipKind
  /** Goes on without a finger on the button. */
  readonly free: boolean
  /** Null until the microphone or the camera is ready. */
  readonly startedAt: number | null
  readonly seconds: number
  readonly levels: ReadonlyArray<number>
  /** What happens with it once the file is there. Null while it records. */
  readonly after: "send" | "wait" | null
  /** Recorded, and waits for a tap on the send button. */
  readonly clip: LocalClip | null
}

export type RecorderNote = "tooShort" | Exclude<ClipTrouble, "asked"> | "hold"

/** How long a note stays, in milliseconds. */
const NOTE_FOR = 4000

/** Everything about the voice message or round video that is being made. */
export const useRecorder = ({
  canSend,
  onClip,
}: {
  /** While this is false, a finished recording waits here instead of going out. */
  canSend: boolean
  onClip: (clip: LocalClip) => void
}) => {
  const [recording, setRecording] = useState<Recording | null>(null)
  const [note, setNote] = useState<RecorderNote | null>(null)
  const latest = useRef({ recording, canSend, onClip })
  // Before the recorder hears that it should stop, because it can answer at once.
  useLayoutEffect(() => {
    latest.current = { recording, canSend, onClip }
  })
  const change = useCallback(
    (parts: Partial<Recording>) => setRecording((now) => now && { ...now, ...parts }),
    [],
  )

  useEffect(() => {
    if (note === null) return
    const timer = setTimeout(() => setNote(null), NOTE_FOR)
    return () => clearTimeout(timer)
  }, [note])

  const running = recording?.after === null ? recording : null
  const startedAt = running?.startedAt ?? null
  const kind = running?.kind
  useEffect(() => {
    if (startedAt === null || kind === undefined) return
    const timer = setInterval(() => {
      const seconds = Math.min(longest(kind), (Date.now() - startedAt) / 1000)
      change(seconds < longest(kind) ? { seconds } : { seconds, after: "wait", free: true })
    }, 200)
    return () => clearInterval(timer)
  }, [startedAt, kind, change])

  // Phones stop the microphone when someone leaves the app. What was said stays.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      const now = latest.current.recording
      if (state !== "background" || now === null || now.after !== null) return
      if (now.startedAt === null) setRecording(null)
      else change({ after: "wait", free: true })
    })
    return () => subscription.remove()
  }, [change])

  useEffect(
    () => () => {
      const { recording } = latest.current
      if (recording?.clip) forgetFile(recording.clip.uri)
    },
    [],
  )

  const cancel = () => {
    if (recording?.clip) forgetFile(recording.clip.uri)
    setRecording(null)
  }

  return {
    recording,
    note,
    hint: () => setNote("hold"),
    begin: (kind: ClipKind, free: boolean) => {
      setNote(null)
      setRecording({
        kind,
        free,
        startedAt: null,
        seconds: 0,
        levels: [],
        after: null,
        clip: null,
      })
    },
    setFree: () => change({ free: true }),
    cancel,
    send: () => {
      if (recording === null) return
      if (recording.clip !== null) {
        if (!canSend) return
        onClip(recording.clip)
        return setRecording(null)
      }
      // It stopped a moment ago, and the file is not there yet.
      if (recording.after !== null) return change({ after: canSend ? "send" : "wait" })
      const { startedAt, kind } = recording
      if (startedAt === null || Date.now() - startedAt < CLIP_SECONDS[kind].min * 1000) {
        cancel()
        return setNote("tooShort")
      }
      change(canSend ? { after: "send" } : { after: "wait", free: true })
    },
    /** For the microphone or the camera. */
    source: {
      onStarted: () => change({ startedAt: Date.now() }),
      onLevel: (level: number) =>
        setRecording((now) => now && { ...now, levels: [...now.levels, level] }),
      onDone: (uri: string) => {
        const { recording, canSend, onClip } = latest.current
        if (recording === null) return forgetFile(uri)
        const { kind, levels } = recording
        const seconds = Math.max(1, Math.round(recording.seconds))
        const clip = { kind, uri, seconds, bars: kind === "voice" ? barsOf(levels) : "" }
        if (recording.after !== "send" || !canSend)
          return change({ clip, after: "wait", free: true })
        setRecording(null)
        onClip(clip)
      },
      onTrouble: (trouble: ClipTrouble) => {
        setRecording(null)
        setNote(trouble === "asked" ? "hold" : trouble)
      },
    },
  }
}

export type RecorderState = ReturnType<typeof useRecorder>
