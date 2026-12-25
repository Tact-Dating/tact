import { useAtomValue } from "@effect/atom-react"
import { type Caption, captionAt, captionsHideContact, MAX_CAPTION_LENGTH } from "@tact/api"
import { useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { useState } from "react"
import { Pressable, StyleSheet, type TextInputProps, View } from "react-native"
import { useSaving } from "../saving.ts"
import { phrasesOfText } from "../speech/phrases.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { PlainField } from "../ui/Field.tsx"
import { Frame } from "../ui/Paper.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { wordListsAtom } from "../wordLists.ts"
import { CaptionText } from "./CaptionText.tsx"
import { cleanCaptions } from "./captions.ts"
import { clock } from "./cut.ts"

/** Lines that are there already. Otherwise people type one text for all of it. */
type Words = "typing" | ReadonlyArray<Caption>

/** What someone says in their video, put right by them. Saved on the way out. */
export function CaptionScreen({
  uri,
  seconds,
  captions,
  onSave,
  onBack,
}: {
  uri: string
  seconds: number
  captions: ReadonlyArray<Caption>
  /** False means that it was not saved. */
  onSave: (captions: ReadonlyArray<Caption>) => Promise<boolean>
  onBack: () => void
}) {
  const texts = useTexts()
  const [typed, setTyped] = useState("")
  const [words, setWords] = useState<Words>(captions.length === 0 ? "typing" : captions)
  const [caption, setCaption] = useState<string | null>(null)
  const player = useVideoPlayer(uri, (player) => {
    player.timeUpdateEventInterval = 0.1
  })

  const lines = words === "typing" ? null : words
  const result = cleanCaptions(lines ?? phrasesOfText(typed, seconds))
  const lists = useAtomValue(wordListsAtom)
  const refused = captionsHideContact(result, lists)
  useEventListener(player, "timeUpdate", ({ currentTime }) =>
    setCaption(captionAt(result, currentTime)?.text ?? null),
  )
  const playFrom = (at: number) => {
    player.currentTime = at
    player.play()
  }
  const leave = useSaving({
    value: result,
    typing: true,
    wrong: refused ? texts.line.contact : null,
    save: onSave,
  })
  const back = () => {
    leave()
    onBack()
  }

  return (
    <Screen onBack={back}>
      <View>
        <Text look="step" accessibilityRole="header">
          {texts.video.captions.title}
        </Text>
        <Text color="soft" style={{ marginTop: 8 }}>
          {words === "typing" ? texts.video.captions.cant : texts.video.captions.note}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.video.play}
          onPress={() => (player.playing ? player.pause() : playFrom(0))}
          style={{
            marginTop: 18,
          }}
        >
          <Frame seed={6} style={{ height: 244 }}>
            <View style={{ flex: 1, justifyContent: "flex-end" }}>
              <VideoView
                player={player}
                nativeControls={false}
                contentFit="cover"
                playsInline
                style={StyleSheet.absoluteFill}
              />
              <View style={{ paddingHorizontal: 12 }}>
                <CaptionText text={caption} />
              </View>
            </View>
          </Frame>
        </Pressable>
        {words === "typing" && (
          <Input
            accessibilityLabel={texts.video.captions.title}
            autoFocus
            value={typed}
            onChangeText={setTyped}
            maxLength={900}
            placeholder={texts.video.captions.placeholder}
            style={{ minHeight: 132, marginTop: 22 }}
          />
        )}
        {lines && (
          <View style={{ gap: 8, marginTop: 22 }}>
            {lines.map(({ text, from }, at) => (
              <View
                // biome-ignore lint/suspicious/noArrayIndexKey: lines stay where they are
                key={at}
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${texts.video.play}, ${texts.video.captions.at(clock(from))}`}
                  onPress={() => playFrom(from)}
                  style={{ width: 48, minHeight: 44, justifyContent: "center" }}
                >
                  <Text look="small" color="soft" style={{ fontVariant: ["tabular-nums"] }}>
                    {clock(from)}
                  </Text>
                </Pressable>
                <Input
                  accessibilityLabel={texts.video.captions.at(clock(from))}
                  value={text}
                  onChangeText={(next) =>
                    setWords(lines.map((line, i) => (i === at ? { ...line, text: next } : line)))
                  }
                  maxLength={MAX_CAPTION_LENGTH}
                  submitBehavior="blurAndSubmit"
                  style={{ flex: 1 }}
                />
              </View>
            ))}
          </View>
        )}
      </View>
      <View style={{ gap: 6 }}>
        <Problem text={refused ? texts.line.contact : null} />
        {lines && (
          <LinkButton
            label={texts.video.captions.none}
            onPress={() => setWords("typing")}
            style={{ alignSelf: "center" }}
          />
        )}
      </View>
    </Screen>
  )
}

const Input = ({ style, ...props }: TextInputProps) => (
  <PlainField multiline {...props} style={[{ lineHeight: 22 }, style]} />
)
