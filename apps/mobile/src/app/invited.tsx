import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  type ChatSummary,
  FaceCheckNeeded,
  type FeedPerson,
  hasWithdrawn,
  LikeRefused,
  type UserId,
} from "@tact/api"
import { Cause, Exit } from "effect"
import { Redirect, useIsFocused, useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { Pressable, View } from "react-native"
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated"
import { useAhead } from "../ahead.ts"
import {
  chatsAtom,
  FEED_KEY,
  INVITED_KEY,
  invitedAhead,
  invitedAtom,
  startedChatsAtom,
  TactApi,
} from "../api.ts"
import { Match } from "../feed/Match.tsx"
import { ageAndPlace } from "../invites/aboutThem.ts"
import { askWhoIAmAtom, sessionAtom } from "../session.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Heart } from "../ui/icons.tsx"
import { TextBar } from "../ui/Loading.tsx"
import { Loads } from "../ui/Loads.tsx"
import { PersonPhoto } from "../ui/Person.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useLoaded } from "../useLoaded.ts"

export default function InvitedRoute() {
  const session = useAtomValue(sessionAtom)
  if (session === null || hasWithdrawn(session.me)) return <Redirect href="/" />
  return <Invited />
}

/** Who joined with their link and says hello. */
function Invited() {
  const texts = useTexts()
  const shown = useShownName()
  const router = useRouter()
  const focused = useIsFocused()
  const loaded = useLoaded(invitedAtom, { fresh: true })
  const like = useAtomSet(TactApi.mutation("Like"), { mode: "promiseExit" })
  const dismiss = useAtomSet(TactApi.mutation("DismissInvited"), { mode: "promiseExit" })
  const change = useAhead(invitedAhead)
  const setStarted = useAtomSet(startedChatsAtom)
  const refreshChats = useAtomRefresh(chatsAtom)
  const refresh = useAtomRefresh(invitedAtom)
  const askWhoIAm = useAtomSet(askWhoIAmAtom)
  const [liking, setLiking] = useState<UserId | null>(null)
  const [match, setMatch] = useState<ChatSummary | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  // Nobody is left, so there is nothing to see here either. The way to a chat leads out too.
  const left = useRef(false)
  const isEmpty = loaded.value?.length === 0 && match === null && liking === null
  useEffect(() => {
    if (!isEmpty || !focused || left.current) return
    left.current = true
    if (router.canGoBack()) router.back()
    else router.replace("/chats")
  }, [isEmpty, focused, router])

  const onLike = async ({ id }: FeedPerson) => {
    if (liking !== null) return
    setProblem(null)
    setLiking(id)
    const exit = await like({ payload: { id } })
    setLiking(null)
    if (exit._tag === "Success") {
      const { match } = exit.value
      // Without a match they have left in the meantime.
      if (match !== null) {
        setStarted((all) => [...all, { ...match, silence: null }])
        refreshChats()
        setMatch(match)
      }
      return refresh()
    }
    const error = Cause.squash(exit.cause)
    if (error instanceof FaceCheckNeeded) {
      askWhoIAm((times) => times + 1)
      return router.push("/face-check")
    }
    if (!(error instanceof LikeRefused)) return setProblem(texts.problems.unreachable)
    // What they have to change before others can hear from them.
    if (error.reason === "hidden") router.push("/who-sees-you")
    else router.push({ pathname: "/edit/[part]", params: { part: "photos" } })
  }

  const onDismiss = ({ id }: FeedPerson) =>
    void change(
      (all) => all.filter((person) => person.id !== id),
      async () =>
        Exit.map(
          await dismiss({ payload: { id }, reactivityKeys: [INVITED_KEY, FEED_KEY] }),
          () => undefined,
        ),
    )

  return (
    <>
      <SettingsScreen title={texts.invite.joined}>
        <Text color="soft">{texts.invite.joinedText}</Text>
        {problem !== null && (
          <View style={{ marginTop: 16 }}>
            <Problem text={problem} />
          </View>
        )}
        <Loads
          loaded={loaded}
          style={{ gap: 30, marginTop: 28 }}
          shapes={
            <View style={row}>
              <PersonPhoto {...PHOTO} loading />
              <TextBar width={140} height={20} />
            </View>
          }
        >
          {(people) =>
            people.map((person, at) => (
              <Waiting
                key={person.id}
                person={person}
                at={at}
                liked={liking === person.id}
                onLike={() => void onLike(person)}
                onDismiss={() => onDismiss(person)}
              />
            ))
          }
        </Loads>
      </SettingsScreen>
      {match !== null && (
        <Match
          chat={match}
          line={texts.invite.joinedWith(shown(match.peer.name))}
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

const PHOTO = { width: 136, height: 164 }
const row = { flexDirection: "row", alignItems: "center", gap: 18 } as const

function Waiting({
  person,
  at,
  liked,
  onLike,
  onDismiss,
}: {
  person: FeedPerson
  at: number
  /** The server is being asked. */
  liked: boolean
  onLike: () => void
  onDismiss: () => void
}) {
  const texts = useTexts()
  const router = useRouter()
  const { hereFor } = person.details
  const who = ageAndPlace(person, texts)
  return (
    <Animated.View layout={LinearTransition.duration(240)} exiting={FadeOut} style={row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${who}. ${texts.feed.more}`}
        onPress={() => router.push({ pathname: "/person/[id]", params: { id: person.id } })}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
      >
        <PersonPhoto {...PHOTO} at={at} photo={person.photos[0]} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text look="heading" style={{ fontSize: 26, lineHeight: 29 }}>
          {who}
        </Text>
        {hereFor && (
          <Text color="soft" style={{ marginTop: 4 }}>
            {texts.feed.hereFor[hereFor]}
          </Text>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${texts.feed.like}, ${who}`}
            accessibilityState={{ busy: liked, disabled: liked }}
            disabled={liked}
            onPress={onLike}
            style={({ pressed }) => ({
              width: 52,
              height: 52,
              borderRadius: 26,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: liked ? colors.ink : colors.butter,
              transform: [{ scale: pressed ? 0.92 : 1 }],
            })}
          >
            <Heart color={liked ? colors.butter : colors.ink} />
          </Pressable>
          <LinkButton
            label={texts.invite.notNow}
            accessibilityLabel={`${texts.invite.notNow}, ${who}`}
            onPress={onDismiss}
          />
        </View>
      </View>
    </Animated.View>
  )
}
