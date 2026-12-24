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
import { sessionAtom } from "../session.ts"
import { Who } from "../signup/Who.tsx"
import { dayText } from "../texts/dayText.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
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
            title={withdrawnAt === null ? texts.consent.title : texts.consent.withdrawnTitle}
          >
            <View style={{ flex: 1, gap: 18 }}>
              <View
                style={{
                  padding: 20,
                  backgroundColor: withdrawnAt === null ? colors.lilac : colors.sand,
                }}
              >
                <Text style={{ fontFamily: fonts.title, fontSize: 20, lineHeight: 25 }}>
                  {MATCHING_CONSENT.text[language]}
                </Text>
              </View>
              <Text color={colors.soft}>
                {withdrawnAt === null
                  ? texts.consent.given(dayText(givenAt, texts))
                  : next === "matching"
                    ? texts.consent.answersDeleted
                    : texts.consent.withdrawn(
                        dayText(withdrawnAt + Duration.toMillis(WITHDRAWN_ANSWERS_STAY), texts),
                      )}
              </Text>
              <View style={{ flex: 1, justifyContent: "flex-end", gap: 6 }}>
                <Problem text={problem} />
                {withdrawnAt === null ? (
                  <LinkButton
                    label={texts.consent.withdraw}
                    disabled={waiting}
                    onPress={() => ask(async () => update(await withdraw({ payload: undefined })))}
                    style={{ alignSelf: "center" }}
                  />
                ) : (
                  <>
                    <MainButton
                      label={next === "matching" ? texts.consent.answer : texts.consent.agree}
                      disabled={waiting}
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
