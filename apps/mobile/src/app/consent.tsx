import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import { MATCHING_CONSENT, type Me, WITHDRAWN_ANSWERS_STAY } from "@tact/api"
import { Duration, type Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Redirect } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import { DeleteAccount } from "../account/DeleteAccount.tsx"
import { leavingTexts } from "../account/leavingTexts.ts"
import { problemOf } from "../account/problems.ts"
import { CHATS_KEY, loginsAtom, TactApi } from "../api.ts"
import { sessionAtom } from "../session.ts"
import { Who } from "../signup/Who.tsx"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { useBack } from "../useBack.ts"

const CHANGES = { mode: "promiseExit" } as const

export default function Consent() {
  const texts = leavingTexts.consent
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
    return problemOf(exit)
  }

  if (answering) {
    return (
      <Who
        onBack={() => setAnswering(false)}
        onDone={async (matching) =>
          update(await saveMatching({ payload: { matching }, reactivityKeys: [CHATS_KEY] }))
        }
      />
    )
  }
  return (
    <SettingsScreen title={withdrawnAt === null ? texts.title : texts.withdrawnTitle}>
      <View style={{ flex: 1, gap: 18 }}>
        <View
          style={{
            padding: 20,
            backgroundColor: withdrawnAt === null ? colors.lilac : colors.sand,
          }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 20, lineHeight: 25 }}>
            {MATCHING_CONSENT.text}
          </Text>
        </View>
        <Text color={colors.soft}>
          {withdrawnAt === null
            ? texts.given(givenAt)
            : next === "matching"
              ? texts.answersDeleted
              : texts.withdrawn(withdrawnAt + Duration.toMillis(WITHDRAWN_ANSWERS_STAY))}
        </Text>
        <View style={{ flex: 1, justifyContent: "flex-end", gap: 6 }}>
          <Problem text={problem} />
          {withdrawnAt === null ? (
            <LinkButton
              label={texts.withdraw}
              disabled={waiting}
              onPress={() => ask(async () => update(await withdraw({ payload: undefined })))}
              style={{ alignSelf: "center" }}
            />
          ) : (
            <>
              <MainButton
                label={next === "matching" ? texts.answer : texts.agree}
                disabled={waiting}
                onPress={() => {
                  if (next === "matching") return setAnswering(true)
                  ask(async () =>
                    update(
                      await agreeAgain({
                        payload: { consent: MATCHING_CONSENT.version },
                        reactivityKeys: [CHATS_KEY],
                      }),
                    ),
                  )
                }}
              />
              <LinkButton
                label={leavingTexts.deleting.title}
                onPress={() => setDeleting(true)}
                style={{ alignSelf: "center" }}
              />
            </>
          )}
        </View>
      </View>
      {deleting && (
        <DeleteAccount
          logins={AsyncResult.getOrElse(logins, () => [])}
          onClose={() => setDeleting(false)}
        />
      )}
    </SettingsScreen>
  )
}
