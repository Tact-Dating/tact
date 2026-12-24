import { useAtomValue } from "@effect/atom-react"
import { hasWithdrawn, MAX_REPORT_NOTE, ReportReason, UserId } from "@tact/api"
import { Schema } from "effect"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { useState } from "react"
import { TextInput, View } from "react-native"
import { useLeaving } from "../../safety/useLeaving.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { Choice, MainButton } from "../../ui/Button.tsx"
import { Screen } from "../../ui/Screen.tsx"
import { Problem, Text } from "../../ui/Text.tsx"
import { colors, fonts } from "../../ui/theme.ts"

const isUserId = Schema.is(UserId)

export default function ReportRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const session = useAtomValue(sessionAtom)
  if (session === null || hasWithdrawn(session.me) || !isUserId(id)) return <Redirect href="/" />
  return <Report id={id} />
}

function Report({ id }: { id: UserId }) {
  const texts = useTexts()
  const router = useRouter()
  const { waiting, problem, report } = useLeaving()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState("")
  const [sent, setSent] = useState(false)

  if (sent) {
    return (
      <Screen>
        <View style={{ gap: 14 }}>
          <Text look="title" accessibilityRole="header">
            {texts.report.doneTitle}
          </Text>
          <Text color={colors.soft}>{texts.report.doneText}</Text>
        </View>
        {/* Not back to the chat, which is gone. */}
        <MainButton label={texts.report.done} onPress={() => router.dismissTo("/")} />
      </Screen>
    )
  }
  return (
    <Screen onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
      <View>
        <Text look="title" accessibilityRole="header">
          {texts.report.title}
        </Text>
        <Text color={colors.soft} style={{ marginTop: 14, marginBottom: 20 }}>
          {texts.report.text}
        </Text>
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {ReportReason.literals.map((each) => (
            <Choice
              key={each}
              one
              label={texts.report.reasons[each]}
              picked={reason === each}
              onPress={() => setReason(each)}
            />
          ))}
        </View>
        <TextInput
          accessibilityLabel={texts.report.note}
          placeholder={texts.report.note}
          placeholderTextColor={colors.quiet}
          selectionColor={colors.gold}
          keyboardAppearance="dark"
          multiline
          value={note}
          onChangeText={setNote}
          maxLength={MAX_REPORT_NOTE}
          textAlignVertical="top"
          style={{
            minHeight: 96,
            marginTop: 18,
            padding: 16,
            borderRadius: 18,
            backgroundColor: colors.bubble,
            fontFamily: fonts.text,
            fontSize: 16,
            color: colors.text,
          }}
        />
      </View>
      <View style={{ gap: 12 }}>
        <Problem text={problem} />
        <MainButton
          label={texts.report.send}
          disabled={reason === null}
          waiting={waiting && texts.loading.sending}
          onPress={async () => {
            if (reason !== null && (await report(id, reason, note))) setSent(true)
          }}
        />
      </View>
    </Screen>
  )
}
