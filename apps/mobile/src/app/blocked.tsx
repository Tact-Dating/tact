import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { BlockedPerson } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { View } from "react-native"
import { useAhead } from "../ahead.ts"
import { BLOCKED_KEY, blockedAhead, blockedAtom, FEED_KEY, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, SecondButton } from "../ui/Button.tsx"
import { Portrait } from "../ui/Portrait.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

export default function BlockedPeople() {
  const texts = useTexts()
  const result = useAtomValue(blockedAtom)
  const refresh = useAtomRefresh(blockedAtom)
  const unblock = useAtomSet(TactApi.mutation("Unblock"), { mode: "promiseExit" })
  const change = useAhead(blockedAhead)
  const free = ({ id }: BlockedPerson) =>
    change(
      (all) => all.filter((person) => person.id !== id),
      () => unblock({ payload: { id }, reactivityKeys: [BLOCKED_KEY, FEED_KEY] }),
    )
  return (
    <SettingsScreen title={texts.blocked.title}>
      {AsyncResult.isSuccess(result) ? (
        <>
          {result.value.map((person) => (
            <Person key={person.id} person={person} onUnblock={() => free(person)} />
          ))}
          <Text color={colors.quiet} style={{ fontSize: 15, marginTop: 18 }}>
            {result.value.length === 0 ? texts.blocked.nobody : texts.blocked.footer}
          </Text>
        </>
      ) : (
        AsyncResult.isFailure(result) && (
          <View style={{ alignItems: "flex-start" }}>
            <Text color={colors.quiet}>{texts.common.unreachable}</Text>
            <LinkButton
              label={texts.common.tryAgain}
              onPress={refresh}
              style={{ marginLeft: -8 }}
            />
          </View>
        )
      )}
    </SettingsScreen>
  )
}

function Person({ person, onUnblock }: { person: BlockedPerson; onUnblock: () => void }) {
  const texts = useTexts()
  // There is no name to show for someone from the feed.
  const who = person.name ?? String(person.age)
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 84,
        borderBottomWidth: 1,
        borderColor: colors.hairline,
      }}
    >
      <Portrait size={54} photo={person.photo} />
      <Text look="label" style={{ flex: 1, fontSize: 17 }}>
        {who}
      </Text>
      <SecondButton
        label={texts.blocked.unblock}
        accessibilityLabel={texts.blocked.unblockWho(who)}
        onPress={onUnblock}
        style={{ minHeight: 44, paddingHorizontal: 16 }}
      />
    </View>
  )
}
