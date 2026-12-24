import { type Caption, captionsHideContact, Language, MAX_CAPTION_LENGTH } from "@tact/api"
import { useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from "react-native"
import { spokenLanguageNames } from "../profile/spokenLanguages.ts"
import { useSaving } from "../saving.ts"
import { phrasesOfText } from "../speech/phrases.ts"
import { writeDown } from "../speech/writeDown.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { Choice, LinkButton, MainButton } from "../ui/Button.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { TextBar } from "../ui/Loading.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { CaptionText } from "./CaptionText.tsx"
import { captionAt, cleanCaptions } from "./captions.ts"
import { clock } from "./cut.ts"

/** Lines come from the phone, or from last time. Otherwise people type one text for all of it. */
type Words = "writing" | "typing" | ReadonlyArray<Caption>

/** What someone says in their video, to be put right before others read it. */
export function CaptionScreen({
  uri,
  seconds,
  spoken = [],
  captions,
  action,
  waiting,
  sent,
  problem,
  onSave,
  onBack,
}: {
  uri: string
  seconds: number
  /** The languages on the profile. */
  spoken?: ReadonlyArray<string>
  /** Those it has already. Without them, the phone writes down what it hears. */
  captions?: ReadonlyArray<Caption>
  /** What the button says. Without one, changes are saved on the way out. */
  action?: string
  waiting: boolean
  /** How much of the video is sent while it waits, from 0 to 1. */
  sent: number
  problem: string | null
  /** Without a button, false means that it was not saved. */
  onSave: (captions: ReadonlyArray<Caption>) => Promise<unknown>
  onBack: () => void
}) {
  const texts = useTexts()
  const own = useLanguage()
  const languages = Language.literals.filter((each) => each === own || spoken.includes(each))
  const [language, setLanguage] = useState<Language>(own)
  const [typed, setTyped] = useState("")
  const [words, setWords] = useState<Words>(
    captions === undefined ? "writing" : captions.length === 0 ? "typing" : captions,
  )
  // Also after it heard nothing, because then it may be the wrong language.
  const [canListen, setCanListen] = useState(captions === undefined)
  const [caption, setCaption] = useState<string | null>(null)
  const player = useVideoPlayer(uri, (player) => {
    player.timeUpdateEventInterval = 0.1
  })

  const writing = words === "writing"
  useEffect(() => {
    if (!writing) return
    let current = true
    writeDown(uri, language)
      .catch((error: unknown) => {
        console.warn("The words were not written down", error)
        return []
      })
      .then((phrases) => {
        if (!current) return
        setCanListen(phrases !== null)
        setWords(phrases === null || phrases.length === 0 ? "typing" : phrases)
      })
    return () => {
      current = false
    }
  }, [writing, uri, language])

  const lines = Array.isArray(words) ? (words as ReadonlyArray<Caption>) : null
  const result = cleanCaptions(lines ?? (writing ? [] : phrasesOfText(typed, seconds)))
  const refused = captionsHideContact(result)
  useEventListener(player, "timeUpdate", ({ currentTime }) =>
    setCaption(captionAt(result, currentTime)),
  )
  const playFrom = (at: number) => {
    player.currentTime = at
    player.play()
  }
  const leave = useSaving({
    value: result,
    typing: true,
    wrong: refused ? texts.line.contact : null,
    off: action !== undefined,
    save: async (captions) => (await onSave(captions)) !== false,
  })
  const save = (all: ReadonlyArray<Caption>) => {
    player.pause()
    void onSave(all)
  }
  const back = () => {
    leave()
    onBack()
  }

  return (
    <Screen onBack={waiting ? undefined : back}>
      <View>
        <Text look="step" accessibilityRole="header">
          {texts.video.captions.title}
        </Text>
        <Text color={colors.soft} style={{ marginTop: 8 }}>
          {words === "typing" ? texts.video.captions.cant : texts.video.captions.note}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.video.play}
          onPress={() => (player.playing ? player.pause() : playFrom(0))}
          style={{
            height: 230,
            marginTop: 18,
            borderRadius: 24,
            overflow: "hidden",
            justifyContent: "flex-end",
            backgroundColor: colors.field,
          }}
        >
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
          {waiting && <EdgeLine radius={24} done={sent} />}
        </Pressable>
        {canListen && languages.length > 1 && (
          <>
            <Text look="label" style={{ marginTop: 22, marginBottom: 10 }}>
              {texts.video.captions.spoken}
            </Text>
            <View
              accessibilityRole="radiogroup"
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
            >
              {languages.map((each) => (
                <Choice
                  key={each}
                  one
                  label={spokenLanguageNames[each]}
                  picked={each === language}
                  onPress={() => {
                    if (each === language) return
                    setLanguage(each)
                    setWords("writing")
                  }}
                />
              ))}
            </View>
          </>
        )}
        {writing && (
          <View style={{ alignItems: "center", gap: 10, marginTop: 28 }}>
            {/* Where the lines will be. */}
            <View accessible={false} style={{ alignSelf: "stretch", gap: 8, marginBottom: 12 }}>
              {[0, 1, 2].map((at) => (
                <TextBar key={at} width="100%" height={48} after={at * 200} style={LINE} />
              ))}
            </View>
            <Text look="label" accessibilityLiveRegion="polite">
              {texts.video.captions.writing}
            </Text>
            <Text look="small" color={colors.quiet} style={{ textAlign: "center" }}>
              {texts.video.captions.wait}
            </Text>
            <LinkButton
              label={texts.video.captions.myself}
              underlined
              onPress={() => setWords("typing")}
            />
          </View>
        )}
        {words === "typing" && (
          <Input
            accessibilityLabel={texts.video.captions.title}
            autoFocus={captions !== undefined}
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
                  <Text look="small" color={colors.quiet} style={{ fontVariant: ["tabular-nums"] }}>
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
        <Problem text={refused ? texts.line.contact : problem} />
        {action === undefined && lines && (
          <LinkButton
            label={texts.video.captions.none}
            onPress={() => setWords("typing")}
            style={{ alignSelf: "center" }}
          />
        )}
        {action !== undefined && (
          <>
            <MainButton
              label={action}
              disabled={refused || result.length === 0}
              waiting={waiting && texts.loading.video}
              onPress={() => save(result)}
            />
            <LinkButton
              label={texts.video.captions.none}
              disabled={waiting}
              onPress={() => save([])}
              style={{ alignSelf: "center" }}
            />
          </>
        )}
      </View>
    </Screen>
  )
}

/** Like the fields that come in its place. */
const LINE = { borderRadius: 16, backgroundColor: colors.field }

function Input({ style, ...props }: TextInputProps) {
  return (
    <TextInput
      multiline
      placeholderTextColor={colors.fieldLine}
      selectionColor={colors.gold}
      keyboardAppearance="dark"
      textAlignVertical="top"
      {...props}
      style={[
        {
          minHeight: 48,
          paddingVertical: 12,
          paddingHorizontal: 16,
          borderRadius: 16,
          backgroundColor: colors.field,
          color: colors.text,
          fontFamily: fonts.text,
          fontSize: 16,
          lineHeight: 22,
        },
        style,
      ]}
    />
  )
}
