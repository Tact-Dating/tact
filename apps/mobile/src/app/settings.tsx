import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { hasWithdrawn, type Login } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable } from "react-native"
import { listLogins } from "../account/changes.ts"
import { DeleteAccount } from "../account/DeleteAccount.tsx"
import { leavingTexts } from "../account/leavingTexts.ts"
import { useLeave } from "../account/useLeave.ts"
import { loginsAtom, TactApi } from "../api.ts"
import { sessionAtom } from "../session.ts"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"

export default function Settings() {
  const router = useRouter()
  const logins = AsyncResult.getOrElse(useAtomValue(loginsAtom), (): ReadonlyArray<Login> => [])
  const signOut = useAtomSet(TactApi.mutation("SignOut"))
  const session = useAtomValue(sessionAtom)
  const leave = useLeave()
  const [deleting, setDeleting] = useState(false)
  const withdrawn = session !== null && hasWithdrawn(session.me)
  return (
    <SettingsScreen title="Settings">
      <Row
        title="How you sign in"
        value={listLogins(logins) || " "}
        onPress={() => router.push("/logins")}
      />
      <Row
        title={leavingTexts.consent.title}
        value={withdrawn ? leavingTexts.consent.isWithdrawn : leavingTexts.consent.isGiven}
        onPress={() => router.push("/consent")}
      />
      <Row
        title="Sign out"
        onPress={() => {
          signOut({ payload: undefined })
          leave()
        }}
      />
      <Row
        title={leavingTexts.deleting.title}
        value={leavingTexts.deleting.short}
        onPress={() => setDeleting(true)}
      />
      {deleting && <DeleteAccount logins={logins} onClose={() => setDeleting(false)} />}
    </SettingsScreen>
  )
}

function Row({ title, value, onPress }: { title: string; value?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 64,
        paddingVertical: 12,
        justifyContent: "center",
        gap: 2,
        borderBottomWidth: 1,
        borderColor: colors.hairline,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ fontFamily: fonts.strong }}>{title}</Text>
      {value !== undefined && (
        <Text look="small" color={colors.soft}>
          {value}
        </Text>
      )}
    </Pressable>
  )
}
