import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { type Caption, PhotoId, type VideoTopic } from "@tact/api"
import { Exit } from "effect"
import * as Crypto from "expo-crypto"
import { useCallback, useState } from "react"
import { Modal, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { problemOf } from "../account/problems.ts"
import { profileAtom, TactApi } from "../api.ts"
import { tokenAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Clock } from "../ui/Clock.tsx"
import { Glow, useBrightScreen, useLit } from "../ui/light.tsx"
import { Hills } from "../ui/Paper.tsx"
import { On } from "../ui/surface.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { CaptionScreen } from "./CaptionScreen.tsx"
import { CutScreen } from "./CutScreen.tsx"
import type { Cut } from "./cut.ts"
import { cutFile } from "./cutFile.ts"
import { Film } from "./Film.tsx"
import { forgetFile, sendVideo } from "./sendVideo.ts"

/** What is left of the film, and the name it gets on the server. */
interface Piece {
  readonly id: PhotoId
  readonly uri: string
  readonly seconds: number
}

/** Films a video, cuts it, adds what is said and puts it on the profile. */
export function MakeVideo({
  spoken,
  onClose,
}: {
  /** The languages on the profile. */
  spoken: ReadonlyArray<string>
  onClose: () => void
}) {
  const texts = useTexts()
  const token = useAtomValue(tokenAtom)
  const refresh = useAtomRefresh(profileAtom)
  const caption = useAtomSet(TactApi.mutation("CaptionVideo"), { mode: "promiseExit" })
  const [topic, setTopic] = useState<VideoTopic>("lookingFor")
  const [light, setLight] = useState(false)
  const [film, setFilm] = useState<string | null>(null)
  const [piece, setPiece] = useState<Piece | null>(null)
  const { waiting, problem, ask, forget } = useAsk()
  /** How much of the video is sent, from 0 to 1. */
  const [sent, setSent] = useState(0)

  const dropPiece = () => {
    // Browsers cut nothing, so there it is the film itself.
    if (piece !== null && piece.uri !== film) forgetFile(piece.uri)
    setPiece(null)
    forget()
  }
  const drop = () => {
    dropPiece()
    if (film !== null) forgetFile(film)
    setFilm(null)
  }
  const close = () => {
    if (waiting) return
    drop()
    onClose()
  }
  const back = () => {
    if (piece === null) return close()
    if (!waiting) dropPiece()
  }
  const use = (film: string, cut: Cut) =>
    ask(async () => {
      const uri = await cutFile(film, cut)
      setPiece({ id: PhotoId.make(Crypto.randomUUID()), uri, seconds: cut[1] - cut[0] })
      return null
    })
  // Trying again after a lost connection sends the same id, so nothing is there twice.
  const send = ({ id, uri }: Piece, captions: ReadonlyArray<Caption>) =>
    ask(async () => {
      setSent(0)
      const refusal = await sendVideo(id, topic, uri, token, setSent).catch((error: unknown) => {
        console.warn(error)
        return "unreachable" as const
      })
      if (refusal === "unreachable") return texts.problems.unreachable
      if (refusal !== null) return texts.video.problems[refusal]
      if (captions.length > 0) {
        const saved = await caption({ payload: { id, captions } })
        if (Exit.isFailure(saved)) return problemOf(saved, texts) ?? texts.problems.unknown
      }
      drop()
      refresh()
      onClose()
      return null
    })
  const onFilmed = useCallback((uri: string) => setFilm(uri), [])

  return (
    <Modal animationType="slide" onRequestClose={back}>
      <SafeAreaProvider>
        {piece !== null ? (
          <CaptionScreen
            uri={piece.uri}
            seconds={piece.seconds}
            spoken={spoken}
            action={texts.video.captions.put}
            waiting={waiting}
            sent={sent}
            problem={problem}
            onSave={(captions) => send(piece, captions)}
            onBack={back}
          />
        ) : (
          <Room light={light && film === null}>
            {film === null ? (
              <Film
                topic={topic}
                onTopic={setTopic}
                light={light}
                onLight={setLight}
                onFilmed={onFilmed}
                onClose={close}
              />
            ) : (
              <CutScreen
                // A new player for a new film.
                key={film}
                film={film}
                waiting={waiting}
                problem={problem}
                onUse={(cut) => void use(film, cut)}
                onAgain={drop}
                onClose={close}
              />
            )}
          </Room>
        )}
      </SafeAreaProvider>
    </Modal>
  )
}

function Room({ light, children }: { light: boolean; children: React.ReactNode }) {
  const insets = useSafeAreaInsets()
  useBrightScreen(light)
  const lit = useLit(light)
  return (
    <View style={{ flex: 1, backgroundColor: colors.pine }}>
      <Hills />
      <Glow on={light} />
      <On surface={lit ? "white" : "pine"}>
        <Clock color={lit ? "dark" : "light"} />
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            paddingTop: insets.top + 24,
            paddingBottom: Math.max(insets.bottom, 12),
            paddingHorizontal: 24,
          }}
        >
          {children}
        </View>
      </On>
    </View>
  )
}
