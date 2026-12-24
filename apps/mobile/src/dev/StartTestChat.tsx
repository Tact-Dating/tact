import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { Person } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useFocusEffect } from "expo-router"
import { useCallback } from "react"
import { View } from "react-native"
import { CHATS_KEY } from "../api.ts"
import { TestButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { TestApi } from "./TestApi.ts"

const peopleAtom = TestApi.query("ListTestPeople", undefined)

/** Stands in for the feed and for liking each other. */
export function StartTestChat() {
  const people = AsyncResult.getOrElse(useAtomValue(peopleAtom), (): ReadonlyArray<Person> => [])
  const refresh = useAtomRefresh(peopleAtom)
  useFocusEffect(useCallback(() => refresh(), [refresh]))
  const [result, start] = useAtom(TestApi.mutation("StartTestChat"))
  if (people.length === 0) {
    return (
      <Text look="small" color={colors.soft}>
        Test: sign up as a second person in another window to start a chat.
      </Text>
    )
  }
  return (
    <View style={{ gap: 8 }}>
      {people.slice(0, 3).map((person) => (
        <TestButton
          key={person.id}
          label={`Test: start a chat with ${person.name}`}
          disabled={AsyncResult.isWaiting(result)}
          onPress={() => start({ payload: { with: person.id }, reactivityKeys: [CHATS_KEY] })}
        />
      ))}
    </View>
  )
}
