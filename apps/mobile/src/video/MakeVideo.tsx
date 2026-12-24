import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { PhotoId, type VideoTopic } from "@tact/api"
import * as Crypto from "expo-crypto"
import { StatusBar } from "expo-status-bar"
import { useCallback, useState } from "react"
import { Modal, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { profileAtom } from "../api.ts"
import { tokenAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { useBrightScreen } from "../ui/light.tsx"
import { colors, litColors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { CutScreen } from "./CutScreen.tsx"
import type { Cut } from "./cut.ts"
import { cutFile } from "./cutFile.ts"
import { Film } from "./Film.tsx"
import { forgetFile, sendVideo } from "./sendVideo.ts"

/** Films a video, cuts it and puts it on the profile. */
export function MakeVideo({ onClose }: { onClose: () => void }) {
  const texts = useTexts()
  const token = useAtomValue(tokenAtom)
  const refresh = useAtomRefresh(profileAtom)
  const [topic, setTopic] = useState<VideoTopic>("lookingFor")
  const [light, setLight] = useState(false)
  const [film, setFilm] = useState<string | null>(null)
  const { waiting, problem, ask, forget } = useAsk()

  const drop = () => {
    if (film !== null) forgetFile(film)
    setFilm(null)
    forget()
  }
  const close = () => {
    if (waiting) return
    drop()
    onClose()
  }
  const use = (film: string, cut: Cut) =>
    ask(async () => {
      const file = await cutFile(film, cut)
      try {
        const id = PhotoId.make(Crypto.randomUUID())
        const refusal = await sendVideo(id, topic, file, token).catch((error: unknown) => {
          console.warn(error)
          return "unreachable" as const
        })
        if (refusal === "unreachable") return texts.problems.unreachable
        if (refusal !== null) return texts.video.problems[refusal]
      } finally {
        if (file !== film) forgetFile(file)
      }
      forgetFile(film)
      refresh()
      onClose()
      return null
    })
  const onFilmed = useCallback((uri: string) => setFilm(uri), [])

  return (
    <Modal animationType="slide" onRequestClose={close}>
      <SafeAreaProvider>
        <Room lit={light && film === null}>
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
      </SafeAreaProvider>
    </Modal>
  )
}

function Room({ lit, children }: { lit: boolean; children: React.ReactNode }) {
  const insets = useSafeAreaInsets()
  useBrightScreen(lit)
  return (
    <View style={{ flex: 1, backgroundColor: lit ? litColors.ground : colors.ground }}>
      <StatusBar style={lit ? "dark" : "light"} />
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
    </View>
  )
}
