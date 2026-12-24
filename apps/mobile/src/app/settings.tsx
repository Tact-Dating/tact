import { useAtomSet, useAtomValue } from "@effect/atom-react"
import type { Login } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { Pressable } from "react-native"
import { listLogins } from "../account/changes.ts"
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
  const setSession = useAtomSet(sessionAtom)
  return (
    <SettingsScreen title={texts.settings.title}>
      <Row
        title={texts.logins.title}
        value={listLogins(logins, texts) || " "}
        onPress={() => router.push("/logins")}
      />
      <FaceCheckRow />
      <Row
        title={texts.language.title}
        value={picked === null ? texts.language.asPhone : languageNames[picked]}
        onPress={() => router.push("/language")}
      />
      <Row
        title={texts.settings.signOut}
        onPress={() => {
          router.dismissAll()
          signOut({ payload: undefined })
          // The router moves a moment later, and needs its screens until then.
          setTimeout(() => setSession(null))
        }}
      />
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
