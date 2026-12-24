import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { Person } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useFocusEffect, useRouter } from "expo-router"
import { useCallback } from "react"
import { View } from "react-native"
import { CHATS_KEY } from "../api.ts"
import { sessionAtom } from "../session.ts"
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
  const router = useRouter()
  const checked = useAtomValue(sessionAtom)?.me.faceCheck.state === "passed"
  if (people.length === 0) {
    return (
      <Text look="small" color={colors.quiet}>
        Test: sign up as a second person in another window, with the face check, to start a chat.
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
          // Like the heart in the feed, it opens the check until that is passed.
          onPress={() =>
            checked
              ? start({ payload: { with: person.id }, reactivityKeys: [CHATS_KEY] })
              : router.push("/face-check")
          }
        />
      ))}
    </View>
  )
}
