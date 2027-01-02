import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { PhotoId, type VideoTopic } from "@tact/api"
import * as Crypto from "expo-crypto"
import { useCallback, useState } from "react"
import { Modal, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { profileAtom } from "../api.ts"
import { notice } from "../errors/notice.ts"
import { tokenAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Clock } from "../ui/Clock.tsx"
import { Glow, useBrightScreen, useLit } from "../ui/light.tsx"
import { Hills } from "../ui/Paper.tsx"
import { bottomSpace } from "../ui/space.ts"
import { On } from "../ui/surface.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { CutScreen } from "./CutScreen.tsx"
import type { Cut } from "./cut.ts"
import { cutFile } from "./cutFile.ts"
import { Film } from "./Film.tsx"
import { forgetFile, sendVideo } from "./sendVideo.ts"
import { useQuietCaptions } from "./useQuietCaptions.ts"

/** What is left of the film, and the name it gets on the server. */
interface Piece {
  readonly id: PhotoId
  readonly uri: string
  readonly cut: Cut
}

/** Films a video, cuts it and puts it on the profile. */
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
  const addCaptions = useQuietCaptions(spoken)
  const [topic, setTopic] = useState<VideoTopic>("lookingFor")
  const [light, setLight] = useState(false)
  const [film, setFilm] = useState<string | null>(null)
  /** Kept when sending failed. */
  const [piece, setPiece] = useState<Piece | null>(null)
  const { waiting, problem, ask, forget } = useAsk()
  /** How much of the video is sent, from 0 to 1. Null before that. */
  const [sent, setSent] = useState<number | null>(null)

  const forgetPiece = (piece: Piece | null) => {
    // Browsers cut nothing, so there it is the film itself.
    if (piece !== null && piece.uri !== film) forgetFile(piece.uri)
  }
  const drop = () => {
    forgetPiece(piece)
    setPiece(null)
    if (film !== null) forgetFile(film)
    setFilm(null)
    forget()
  }
  const close = () => {
    if (waiting) return
    drop()
    onClose()
  }
  // Trying again after a lost connection sends the same id, so nothing is there twice.
  const pieceOf = async (film: string, cut: Cut) => {
    if (piece?.cut[0] === cut[0] && piece.cut[1] === cut[1]) return piece
    const uri = await cutFile(film, cut)
    const next = { id: PhotoId.make(Crypto.randomUUID()), uri, cut }
    forgetPiece(piece)
    setPiece(next)
    return next
  }
  const use = (film: string, cut: Cut) =>
    ask(async () => {
      setSent(null)
      const piece = await pieceOf(film, cut)
      setSent(0)
      const refusal = await sendVideo(piece.id, topic, piece.uri, token, setSent).catch(
        (error: unknown) => {
          notice("The video was not added", error)
          return "unreachable" as const
        },
      )
      if (refusal === "unreachable") return texts.problems.unreachable
      if (refusal !== null) return texts.video.problems[refusal]
      refresh()
      void addCaptions(piece.id, piece.uri).finally(() => forgetPiece(piece))
      forgetFile(film)
      onClose()
      return null
    })
  const onFilmed = useCallback((uri: string) => setFilm(uri), [])

  return (
    <Modal animationType="slide" onRequestClose={close}>
      <SafeAreaProvider>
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
              sent={sent}
              problem={problem}
              onUse={(cut) => void use(film, cut)}
              onAgain={drop}
              onClose={close}
            />
          )}
        </Room>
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
            paddingBottom: bottomSpace(insets),
            paddingHorizontal: 24,
          }}
        >
          {children}
        </View>
      </On>
    </View>
  )
}
