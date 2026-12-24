import { useAtomValue } from "@effect/atom-react"
import { hasWithdrawn, MAX_REPORT_NOTE, ReportReason, UserId } from "@tact/api"
import { Schema } from "effect"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import { useLeaving } from "../../safety/useLeaving.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { Choice, MainButton } from "../../ui/Button.tsx"
import { NoteField } from "../../ui/NoteField.tsx"
import { Screen } from "../../ui/Screen.tsx"
import { Slides } from "../../ui/Slides.tsx"
import { Problem, Text } from "../../ui/Text.tsx"
import { colors } from "../../ui/theme.ts"

const ORDER = ["form", "sent"] as const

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

  // Back to the tab they came from, past the chat, which is gone.
  const leave = () => (router.canDismiss() ? router.dismissAll() : router.replace("/"))

  return (
    <Slides order={ORDER} at={sent ? "sent" : "form"}>
      {sent ? (
        <Screen>
          <View style={{ gap: 14 }}>
            <Text look="title" accessibilityRole="header">
              {texts.report.doneTitle}
            </Text>
            <Text color={colors.soft}>{texts.report.doneText}</Text>
          </View>
          <MainButton label={texts.report.done} onPress={leave} />
        </Screen>
      ) : (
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
            <NoteField
              label={texts.report.note}
              value={note}
              onChange={setNote}
              maxLength={MAX_REPORT_NOTE}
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
      )}
    </Slides>
  )
}
