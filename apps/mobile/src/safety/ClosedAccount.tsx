import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { Decision, Login } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"
import { View } from "react-native"
import { DeleteAccount } from "../account/DeleteAccount.tsx"
import { loginsAtom, TactApi } from "../api.ts"
import { sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Screen, ScreenCorner } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"
import { AppealForm } from "./AppealForm.tsx"
import { DecisionFacts } from "./DecisionFacts.tsx"
import { Rules } from "./Rules.tsx"

const ORDER = ["closed", "appeal", "waiting", "final", "rules"] as const

/** All that is left of the app once a moderator closed the account. */
export function ClosedAccount({ decision }: { decision: Decision }) {
  const texts = useTexts()
  const [session, setSession] = useAtom(sessionAtom)
  const signOut = useAtomSet(TactApi.mutation("SignOut"))
  const logins = AsyncResult.getOrElse(useAtomValue(loginsAtom), (): ReadonlyArray<Login> => [])
  const [asking, setAsking] = useState(false)
  const [reading, setReading] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const at =
    decision.appeal === "waiting"
      ? "waiting"
      : decision.appeal === "rejected"
        ? "final"
        : asking
          ? "appeal"
          : "closed"
  const leave = (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        columnGap: 28,
        marginBottom: -8,
      }}
    >
      <LinkButton label={texts.rules.read} onPress={() => setReading(true)} />
      <LinkButton
        label={texts.settings.signOut}
        onPress={() => {
          signOut({ payload: undefined })
          setSession(null)
        }}
      />
    </View>
  )

  const screen = () => {
    if (reading) return <Rules onClose={() => setReading(false)} />
    if (at === "appeal") {
      return (
        <AppealForm
          id={decision.id}
          onClose={() => setAsking(false)}
          onSent={(me) => session && setSession({ ...session, me })}
        />
      )
    }
    if (at === "waiting") {
      return (
        <Screen surface="night" scene="night" topHeight={300}>
          <Words title={texts.decision.waiting.title} lines={[texts.decision.waiting.text]} />
          {leave}
        </Screen>
      )
    }
    if (at === "final") {
      return (
        <Screen surface="night" scene="night" topHeight={300}>
          <Words
            title={texts.closed.finalTitle}
            lines={[texts.closed.finalText, texts.closed.gone]}
          />
          {leave}
        </Screen>
      )
    }
    return (
      <Screen surface="night" scene="night" topHeight={300}>
        <View style={{ gap: 24 }}>
          <Words title={texts.closed.title} lines={[texts.closed.text, texts.closed.again]} />
          <DecisionFacts decision={decision} />
        </View>
        <View style={{ gap: 4 }}>
          {decision.appeal === "tooLate" ? (
            <Text color="soft" style={{ textAlign: "center" }}>
              {texts.decision.tooLate}
            </Text>
          ) : (
            <MainButton label={texts.decision.askAgain} onPress={() => setAsking(true)} />
          )}
          {leave}
        </View>
      </Screen>
    )
  }
  return (
    <>
      <ScreenCorner
        value={<LinkButton label={texts.deleting.title} onPress={() => setDeleting(true)} />}
      >
        <Slides order={ORDER} at={reading ? "rules" : at}>
          {screen()}
        </Slides>
      </ScreenCorner>
      {deleting && <DeleteAccount logins={logins} onClose={() => setDeleting(false)} />}
    </>
  )
}

const Words = ({ title, lines }: { title: string; lines: ReadonlyArray<string> }) => (
  <View style={{ gap: 14 }}>
    <Text look="title" accessibilityRole="header">
      {title}
    </Text>
    {lines.map((line, at) => (
      <Text key={line} look={at === 0 ? "lead" : "body"} color="soft">
        {line}
      </Text>
    ))}
  </View>
)
