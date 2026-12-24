import { useAtomSet } from "@effect/atom-react"
import type { BlockedPerson } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import Animated, {
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated"
import { useAhead } from "../ahead.ts"
import { BLOCKED_KEY, blockedAhead, blockedAtom, FEED_KEY, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { Breathing, TextBar } from "../ui/Loading.tsx"
import { Portrait } from "../ui/Portrait.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"
import { useLoaded } from "../useLoaded.ts"

export default function BlockedPeople() {
  const texts = useTexts()
  const blocked = useLoaded(blockedAtom)
  const people = blocked.value
  const unblock = useAtomSet(TactApi.mutation("Unblock"), { mode: "promiseExit" })
  const change = useAhead(blockedAhead)
  const free = ({ id }: BlockedPerson) =>
    change(
      (all) => all.filter((person) => person.id !== id),
      () => unblock({ payload: { id }, reactivityKeys: [BLOCKED_KEY, FEED_KEY] }),
    )
  return (
    <SettingsScreen title={texts.blocked.title}>
      {people !== undefined ? (
        <>
          {people.map((person) => (
            <Person key={person.id} person={person} onUnblock={() => free(person)} />
          ))}
          <Animated.View layout={MOVE_UP}>
            <Text color={colors.quiet} style={{ fontSize: 15, marginTop: 18 }}>
              {people.length === 0 ? texts.blocked.nobody : texts.blocked.footer}
            </Text>
          </Animated.View>
        </>
      ) : (
        <WhileLoading loaded={blocked}>
          {[0, 1, 2].map((at) => (
            <View key={at} style={row}>
              <Breathing after={at * 150} style={PLACE} />
              <TextBar width={120} after={at * 150} />
            </View>
          ))}
        </WhileLoading>
      )}
    </SettingsScreen>
  )
}

/** How long someone who is unblocked takes to fade, in milliseconds. Then the others move up. */
const FADES = 200
const MOVE_UP = LinearTransition.duration(240)

const row = {
  flexDirection: "row",
  alignItems: "center",
  gap: 14,
  minHeight: 84,
  borderBottomWidth: 1,
  borderColor: colors.hairline,
} as const

/** Where a photo will be. */
const PLACE = { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.deepBurgundy }

function Person({ person, onUnblock }: { person: BlockedPerson; onUnblock: () => void }) {
  const texts = useTexts()
  // There is no name to show for someone from the feed.
  const who = person.name ?? String(person.age)
  const [going, setGoing] = useState(false)
  const fade = useAnimatedStyle(() => ({
    opacity: withTiming(going ? 0 : 1, { duration: FADES, reduceMotion: ReduceMotion.Never }),
  }))
  return (
    <Animated.View style={[row, fade]} layout={MOVE_UP}>
      <Portrait size={54} photo={person.photo} />
      <Text look="label" style={{ flex: 1, fontSize: 17 }}>
        {who}
      </Text>
      <SecondButton
        label={texts.blocked.unblock}
        accessibilityLabel={texts.blocked.unblockWho(who)}
        disabled={going}
        onPress={() => {
          setGoing(true)
          setTimeout(onUnblock, FADES)
        }}
        style={{ minHeight: 44, paddingHorizontal: 16 }}
      />
    </Animated.View>
  )
}
