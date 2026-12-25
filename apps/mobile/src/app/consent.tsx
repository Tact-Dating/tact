import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import { MATCHING_CONSENT, type Me, WITHDRAWN_ANSWERS_STAY } from "@tact/api"
import { Duration, type Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Redirect } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import { DeleteAccount } from "../account/DeleteAccount.tsx"
import { problemOf } from "../account/problems.ts"
import { CHATS_KEY, loginsAtom, TactApi } from "../api.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { sessionAtom } from "../session.ts"
import { Who } from "../signup/Who.tsx"
import { dayText } from "../texts/dayText.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { useBack } from "../useBack.ts"

const ORDER = ["consent", "answers"] as const
const CHANGES = { mode: "promiseExit" } as const

export default function Consent() {
  const language = useLanguage()
  const texts = useTexts()
  const [session, setSession] = useAtom(sessionAtom)
  const logins = useAtomValue(loginsAtom)
  const withdraw = useAtomSet(TactApi.mutation("WithdrawConsent"), CHANGES)
  const agreeAgain = useAtomSet(TactApi.mutation("AgreeAgain"), CHANGES)
  const saveMatching = useAtomSet(TactApi.mutation("SetMatching"), CHANGES)
  const { waiting, problem, ask } = useAsk()
  const { blocked, note: needs } = useNeedsInternet()
  const [answering, setAnswering] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useBack(answering ? () => setAnswering(false) : undefined)

  const consent = session?.me.consent
  if (!session || !consent) return <Redirect href="/" />
  const { next } = session.me
  const { givenAt, withdrawnAt } = consent

  /** Takes over what the server says now. */
  const update = (exit: Exit.Exit<Me, unknown>) => {
    if (exit._tag === "Success") {
      setSession({ ...session, me: exit.value })
      setAnswering(exit.value.next === "matching")
    }
    return problemOf(exit, texts)
  }

  return (
    <>
      <Slides order={ORDER} at={answering ? "answers" : "consent"}>
        {answering ? (
          <Who
            onBack={() => setAnswering(false)}
            onDone={async (matching) =>
              update(await saveMatching({ payload: { matching }, reactivityKeys: [CHATS_KEY] }))
            }
          />
        ) : (
          <SettingsScreen
            surface="pine"
            title={withdrawnAt === null ? texts.consent.title : texts.consent.withdrawnTitle}
          >
            <View style={{ flex: 1, gap: 18 }}>
              <Paper
                surface={withdrawnAt === null ? "paper" : "mint"}
                seed={15}
                style={{ marginTop: 6, paddingVertical: 18, paddingHorizontal: 20 }}
              >
                <Text>{MATCHING_CONSENT.text[language]}</Text>
              </Paper>
              <Text color="soft">
                {withdrawnAt === null
                  ? texts.consent.given(dayText(givenAt, texts))
                  : next === "matching"
                    ? texts.consent.answersDeleted
                    : texts.consent.withdrawn(
                        dayText(withdrawnAt + Duration.toMillis(WITHDRAWN_ANSWERS_STAY), texts),
                      )}
              </Text>
              <View style={{ flex: 1, justifyContent: "flex-end", gap: 6 }}>
                {needs ?? <Problem text={problem} />}
                {withdrawnAt === null ? (
                  <SecondButton
                    label={texts.consent.withdraw}
                    disabled={blocked}
                    waiting={waiting && texts.loading.saving}
                    onPress={() => ask(async () => update(await withdraw({ payload: undefined })))}
                  />
                ) : (
                  <>
                    <MainButton
                      label={next === "matching" ? texts.consent.answer : texts.consent.agree}
                      disabled={blocked}
                      waiting={waiting && texts.loading.saving}
                      onPress={() => {
                        if (next === "matching") return setAnswering(true)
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
                      label={texts.deleting.title}
                      onPress={() => setDeleting(true)}
                      style={{ alignSelf: "center" }}
                    />
                  </>
                )}
              </View>
            </View>
          </SettingsScreen>
        )}
      </Slides>
      {deleting && (
        <DeleteAccount
          logins={AsyncResult.getOrElse(logins, () => [])}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  )
}
