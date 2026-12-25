import { useAtom, useAtomSet } from "@effect/atom-react"
import { MATCHING_CONSENT, type Me } from "@tact/api"
import type { Exit } from "effect"
import { useState } from "react"
import { View } from "react-native"
import { CHATS_KEY, TactApi } from "../api.ts"
import { sessionAtom } from "../session.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { problemOf } from "./problems.ts"

const CHANGES = { mode: "promiseExit" } as const

/** All there is of the app until someone has answered to words that have changed. */
export function NewConsent() {
  const texts = useTexts()
  const language = useLanguage()
  const [session, setSession] = useAtom(sessionAtom)
  const withdraw = useAtomSet(TactApi.mutation("WithdrawConsent"), CHANGES)
  const agreeAgain = useAtomSet(TactApi.mutation("AgreeAgain"), CHANGES)
  const { waiting, problem, ask } = useAsk()
  const [agrees, setAgrees] = useState(true)

  const update = (exit: Exit.Exit<Me, unknown>) => {
    if (session !== null && exit._tag === "Success") setSession({ ...session, me: exit.value })
    return problemOf(exit, texts)
  }

  return (
    <Screen surface="pine">
      <View style={{ gap: 18 }}>
        <Text look="title" accessibilityRole="header">
          {texts.newConsent.title}
        </Text>
        <Text look="lead" color="soft">
          {texts.newConsent.text}
        </Text>
        <Paper surface="paper" seed={15} style={{ paddingVertical: 18, paddingHorizontal: 20 }}>
          <Text look="small">{MATCHING_CONSENT.text[language]}</Text>
        </Paper>
      </View>
      <View style={{ gap: 6 }}>
        <Problem text={problem} />
        <MainButton
          label={texts.newConsent.agree}
          waiting={waiting && agrees && texts.loading.saving}
          onPress={() => {
            setAgrees(true)
            ask(async () =>
              update(
                await agreeAgain({
                  payload: { consent: { version: MATCHING_CONSENT.version, language } },
                  reactivityKeys: [CHATS_KEY],
                }),
              ),
            )
          }}
        />
        <LinkButton
          label={texts.newConsent.decline}
          onPress={() => {
            setAgrees(false)
            ask(async () => update(await withdraw({ payload: undefined })))
          }}
          style={{ alignSelf: "center" }}
        />
      </View>
    </Screen>
  )
}
