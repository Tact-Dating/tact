import { useAtomSet } from "@effect/atom-react"
import type { BlockedPerson } from "@tact/api"
import { Exit } from "effect"
import { useRouter } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import Animated, {
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated"
import { useAhead } from "../ahead.ts"
import {
  BLOCKED_KEY,
  blockedAhead,
  blockedAtom,
  endedChatsAtom,
  FEED_KEY,
  TactApi,
} from "../api.ts"
import { dayText } from "../texts/dayText.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { LinkButton, SmallButton } from "../ui/Button.tsx"
import { TextBar } from "../ui/Loading.tsx"
import { Loads } from "../ui/Loads.tsx"
import { PersonPhoto } from "../ui/Person.tsx"
import { Row } from "../ui/Row.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"
import { useLoaded } from "../useLoaded.ts"

export default function BlockedPeople() {
  const texts = useTexts()
  const blocked = useLoaded(blockedAtom)
  const unblock = useAtomSet(TactApi.mutation("Unblock"), { mode: "promiseExit" })
  const change = useAhead(blockedAhead)
  const free = ({ id }: BlockedPerson) =>
    change(
      (all) => all.filter((person) => person.id !== id),
      async () =>
        Exit.map(
          await unblock({ payload: { id }, reactivityKeys: [BLOCKED_KEY, FEED_KEY] }),
          () => undefined,
        ),
    )
  return (
    <SettingsScreen title={texts.blocked.title}>
      <Loads
        loaded={blocked}
        shapes={[0, 1, 2].map((at) => (
          <View key={at} style={row}>
            <PersonPhoto width={86} height={102} loading at={at} />
            <TextBar width={120} after={at * 150} />
          </View>
        ))}
      >
        {(people) => (
          <>
            {people.map((person, at) => (
              <Person key={person.id} at={at} person={person} onUnblock={() => free(person)} />
            ))}
            <Animated.View layout={MOVE_UP}>
              <Text color="soft" style={{ fontSize: 15, marginTop: 18 }}>
                {people.length === 0 ? texts.blocked.nobody : texts.blocked.footer}
              </Text>
              <EndedChats />
            </Animated.View>
          </>
        )}
      </Loads>
    </SettingsScreen>
  )
}

/** Whoever says goodbye can still tell us about the other one. The names are all that is left. */
function EndedChats() {
  const texts = useTexts()
  const shown = useShownName()
  const router = useRouter()
  const { value: chats = [] } = useLoaded(endedChatsAtom, { fresh: "always" })
  if (chats.length === 0) return null
  return (
    <View style={{ marginTop: 40 }}>
      <Text look="heading" accessibilityRole="header">
        {texts.blocked.ended}
      </Text>
      <Text color="soft" style={{ fontSize: 15, marginTop: 6, marginBottom: 6 }}>
        {texts.blocked.endedText}
      </Text>
      {chats.map(({ id, name, endedAt }) => (
        <Row
          key={id}
          title={shown(name)}
          value={dayText(endedAt, texts)}
          end={
            <LinkButton
              label={texts.blocked.report}
              accessibilityLabel={texts.blocked.reportWho(shown(name))}
              onPress={() => router.push({ pathname: "/report/[id]", params: { id, over: "yes" } })}
            />
          }
        />
      ))}
    </View>
  )
}

/** How long someone who is unblocked takes to fade, in milliseconds. Then the others move up. */
const FADES = 200
const MOVE_UP = LinearTransition.duration(240)

const row = {
  flexDirection: "row",
  alignItems: "center",
  gap: 14,
  marginTop: 18,
} as const

function Person({
  person,
  at,
  onUnblock,
}: {
  person: BlockedPerson
  at: number
  onUnblock: () => void
}) {
  const texts = useTexts()
  const shown = useShownName()
  // There is no name to show for someone from the feed.
  const who = person.name === null ? String(person.age) : shown(person.name)
  const [going, setGoing] = useState(false)
  const fade = useAnimatedStyle(() => ({
    opacity: withTiming(going ? 0 : 1, { duration: FADES, reduceMotion: ReduceMotion.Never }),
  }))
  return (
    <Animated.View style={[row, fade]} layout={MOVE_UP}>
      <PersonPhoto width={86} height={102} at={at} photo={person.photo} />
      <Text look="heading" style={{ flex: 1 }}>
        {who}
      </Text>
      <SmallButton
        label={texts.blocked.unblock}
        accessibilityLabel={texts.blocked.unblockWho(who)}
        disabled={going}
        onPress={() => {
          setGoing(true)
          setTimeout(onUnblock, FADES)
        }}
        main={false}
      />
    </Animated.View>
  )
}
