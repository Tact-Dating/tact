import { useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  type ChatSummary,
  FaceCheckNeeded,
  type FeedPerson,
  hasWithdrawn,
  LikeRefused,
} from "@tact/api"
import { Cause } from "effect"
import { Redirect, useIsFocused, useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { Pressable, View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { CHATS_KEY, FEED_KEY, INVITED_KEY, inviterAtom, startedChatsAtom, TactApi } from "../api.ts"
import { Match } from "../feed/Match.tsx"
import { ageAndPlace } from "../invites/aboutThem.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { askWhoIAmAtom, sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Scene } from "../ui/Scene.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { useLoaded } from "../useLoaded.ts"

export default function InviterRoute() {
  const session = useAtomValue(sessionAtom)
  const { value: newest } = useLoaded(inviterAtom)
  // They stay in sight while this screen slides away. After the answer, someone else who waits
  // for one comes the next time.
  const [person, setPerson] = useState(newest)
  const [answered, setAnswered] = useState(false)
  if (newest && newest !== person && !answered) setPerson(newest)
  if (session === null || hasWithdrawn(session.me) || !person) return <Redirect href="/" />
  return (
    <Inviter
      key={person.id}
      person={person}
      isGone={answered || newest === null}
      onAnswered={() => setAnswered(true)}
    />
  )
}

/** Whose link they came with. Only the answer decides whether the other one hears of it. */
function Inviter({
  person,
  isGone,
  onAnswered,
}: {
  person: FeedPerson
  isGone: boolean
  onAnswered: () => void
}) {
  const texts = useTexts()
  const router = useRouter()
  const focused = useIsFocused()
  const answer = useAtomSet(TactApi.mutation("AnswerInviter"), { mode: "promiseExit" })
  const askWhoIAm = useAtomSet(askWhoIAmAtom)
  const { waiting, problem, ask } = useAsk()
  const { blocked, note } = useNeedsInternet()
  const [hello, setHello] = useState(false)
  /** The other one had liked them in the feed before. */
  const [match, setMatch] = useState<ChatSummary | null>(null)
  const setStarted = useAtomSet(startedChatsAtom)
  const left = useRef(false)
  const [photo] = person.photos
  const { hereFor } = person.details

  // After the answer, after blocking them, or because they are not in Tact any more.
  useEffect(() => {
    if (!isGone || !focused || waiting || match !== null || left.current) return
    left.current = true
    router.canGoBack() ? router.back() : router.replace("/")
  }, [isGone, focused, waiting, match, router])

  const say = (hello: boolean) => {
    setHello(hello)
    void ask(async () => {
      const exit = await answer({
        payload: { id: person.id, hello },
        reactivityKeys: [INVITED_KEY, FEED_KEY, CHATS_KEY],
      })
      if (exit._tag === "Success") {
        const match = exit.value
        if (match) {
          setStarted((all) => [...all, { ...match, silence: null }])
          setMatch(match)
        }
        onAnswered()
        return null
      }
      const error = Cause.squash(exit.cause)
      if (error instanceof FaceCheckNeeded) {
        // A moderator may have asked for a new one.
        askWhoIAm((times) => times + 1)
        router.replace("/face-check")
        return null
      }
      if (error instanceof LikeRefused) {
        // While they hide from everyone, nobody could answer the hello.
        router.push("/who-sees-you")
        return null
      }
      return problemOf(exit, texts)
    })
  }

  return (
    <>
      <Screen
        topHeight={520}
        top={() => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={texts.feed.more}
            onPress={() => router.push({ pathname: "/person/[id]", params: { id: person.id } })}
            style={{ flex: 1 }}
          >
            {photo ? (
              <PhotoView photo={photo} faceFirst hidden={photo.state === "blurred"} blurring={20} />
            ) : (
              <Scene name="shore" position="top" />
            )}
          </Pressable>
        )}
      >
        <View style={{ gap: 10 }}>
          <Text look="step" accessibilityRole="header">
            {texts.invite.inviter}
          </Text>
          <Text look="lead">
            {[ageAndPlace(person, texts), ...(hereFor ? [texts.feed.hereFor[hereFor]] : [])]
              .map((part) => `${part}.`)
              .join(" ")}
          </Text>
          <Text color="soft">{texts.invite.inviterText}</Text>
        </View>
        <View style={{ gap: 12 }}>
          {note ?? <Problem text={problem} />}
          <MainButton
            label={texts.invite.hello}
            disabled={waiting || blocked}
            waiting={waiting && hello && texts.loading.sending}
            onPress={() => say(true)}
          />
          <SecondButton
            label={texts.invite.keep}
            disabled={waiting || blocked}
            waiting={waiting && !hello && texts.loading.moment}
            onPress={() => say(false)}
          />
        </View>
      </Screen>
      {match !== null && (
        <Match
          chat={match}
          onClose={() => setMatch(null)}
          onTalk={() => {
            left.current = true
            setMatch(null)
            router.replace({ pathname: "/chat/[id]", params: { id: match.id } })
          }}
        />
      )}
    </>
  )
}
