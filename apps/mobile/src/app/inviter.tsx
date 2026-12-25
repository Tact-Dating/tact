import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { FaceCheckNeeded, type FeedPerson, hasWithdrawn } from "@tact/api"
import { Cause } from "effect"
import { Redirect, useIsFocused, useRouter } from "expo-router"
import { useEffect, useState } from "react"
import { Pressable, View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { INVITED_KEY, inviterAtom, TactApi } from "../api.ts"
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
  // They stay in sight while this screen slides away.
  const [person, setPerson] = useState(newest)
  if (newest && newest !== person) setPerson(newest)
  if (session === null || hasWithdrawn(session.me) || !person) return <Redirect href="/" />
  return <Inviter person={person} isGone={newest === null} />
}

/** Whose link they joined with. Only the answer decides whether the other one hears of it. */
function Inviter({ person, isGone }: { person: FeedPerson; isGone: boolean }) {
  const texts = useTexts()
  const router = useRouter()
  const focused = useIsFocused()
  const answer = useAtomSet(TactApi.mutation("AnswerInviter"), { mode: "promiseExit" })
  const askWhoIAm = useAtomSet(askWhoIAmAtom)
  const { waiting, problem, ask } = useAsk()
  const { blocked, note } = useNeedsInternet()
  const [hello, setHello] = useState(false)
  const [photo] = person.photos
  const { hereFor } = person.details

  // After the answer, after blocking them, or because they are not in Tact any more.
  useEffect(() => {
    if (isGone && focused) router.canGoBack() ? router.back() : router.replace("/")
  }, [isGone, focused, router])

  const say = (hello: boolean) => {
    setHello(hello)
    void ask(async () => {
      const exit = await answer({ payload: { hello }, reactivityKeys: [INVITED_KEY] })
      if (exit._tag === "Failure" && Cause.squash(exit.cause) instanceof FaceCheckNeeded) {
        // A moderator may have asked for a new one.
        askWhoIAm((times) => times + 1)
        router.replace("/face-check")
        return null
      }
      return problemOf(exit, texts)
    })
  }

  return (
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
  )
}
