import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { hasWithdrawn, type Login } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable } from "react-native"
import { listLogins } from "../account/changes.ts"
import { DeleteAccount } from "../account/DeleteAccount.tsx"
import { useLeave } from "../account/useLeave.ts"
import { loginsAtom, TactApi } from "../api.ts"
import { FaceCheckRow } from "../face/FaceCheckRow.tsx"
import { sessionAtom } from "../session.ts"
import { languageNames } from "../texts/languages.ts"
import { pickedLanguageAtom, useTexts } from "../texts/useTexts.ts"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"

export default function Settings() {
  const router = useRouter()
  const texts = useTexts()
  const picked = useAtomValue(pickedLanguageAtom)
  const logins = AsyncResult.getOrElse(useAtomValue(loginsAtom), (): ReadonlyArray<Login> => [])
  const signOut = useAtomSet(TactApi.mutation("SignOut"))
  const session = useAtomValue(sessionAtom)
  const leave = useLeave()
  const [deleting, setDeleting] = useState(false)
  const withdrawn = session !== null && hasWithdrawn(session.me)
  return (
    <SettingsScreen title={texts.settings.title}>
      <Row
        title={texts.logins.title}
        value={listLogins(logins, texts) || " "}
        onPress={() => router.push("/logins")}
      />
      <FaceCheckRow />
      <Row
        title={texts.consent.title}
        value={withdrawn ? texts.consent.isWithdrawn : texts.consent.isGiven}
        onPress={() => router.push("/consent")}
      />
      <Row
        title={texts.language.title}
        value={picked === null ? texts.language.asPhone : languageNames[picked]}
        onPress={() => router.push("/language")}
      />
      <Row
        title={texts.settings.signOut}
        onPress={() => {
          signOut({ payload: undefined })
          leave()
        }}
      />
      <Row
        title={texts.deleting.title}
        value={texts.deleting.short}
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
