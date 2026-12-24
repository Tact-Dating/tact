import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  type Login,
  LoginKind,
  type LoginProof,
  type OwnProof,
  type PhoneNumber,
  type Provider,
} from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"
import { View } from "react-native"
import { askProvider, providers } from "../account/askProvider.ts"
import {
  type Change,
  confirmingLogin,
  doneText,
  explain,
  loginNames,
  questionFor,
} from "../account/changes.ts"
import { failureOf, problemOf } from "../account/problems.ts"
import { LOGINS_KEY, loginsAtom, TactApi } from "../api.ts"
import { CodeStep } from "../signup/CodeStep.tsx"
import { NumberStep } from "../signup/NumberStep.tsx"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { LoginIcon } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Sheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { useBack } from "../useBack.ts"

/** Asking first, then confirming it's them, then the new login if there is one. */
type Step =
  | { readonly at: "list" }
  | { readonly at: "ask" | "ownCode" | "newProvider" | "newNumber"; readonly change: Change }
  | { readonly at: "newCode"; readonly change: Change; readonly phone: PhoneNumber }
  | { readonly at: "taken"; readonly change: Change }

const LIST: Step = { at: "list" }

export default function Logins() {
  const result = useAtomValue(loginsAtom)
  const refresh = useAtomRefresh(loginsAtom)
  const logins = AsyncResult.getOrElse(result, (): ReadonlyArray<Login> => [])
  const [step, setStep] = useState<Step>(LIST)
  const [done, setDone] = useState<string | null>(null)
  const { waiting, problem, ask, forget } = useAsk()

  const sendOwnCode = useAtomSet(TactApi.mutation("SendOwnCode"), { mode: "promiseExit" })
  const confirm = useAtomSet(TactApi.mutation("ConfirmItsMe"), { mode: "promiseExit" })
  const sendCode = useAtomSet(TactApi.mutation("SendCode"), { mode: "promiseExit" })
  const connect = useAtomSet(TactApi.mutation("ConnectLogin"), { mode: "promiseExit" })
  const disconnect = useAtomSet(TactApi.mutation("DisconnectLogin"), { mode: "promiseExit" })

  const stop = () => {
    forget()
    setStep(LIST)
  }
  const start = (change: Change) => {
    forget()
    setDone(null)
    setStep({ at: "ask", change })
  }
  const finish = (change: Change) => {
    setDone(doneText(change))
    setStep(LIST)
  }

  const confirmed = async (change: Change, proof: OwnProof) => {
    const exit = await confirm({ payload: { proof } })
    if (exit._tag === "Failure") return problemOf(exit)
    if (change.what !== "disconnect") {
      setStep({ at: change.kind === "phone" ? "newNumber" : "newProvider", change })
      return null
    }
    const cut = await disconnect({ payload: { kind: change.kind }, reactivityKeys: [LOGINS_KEY] })
    if (cut._tag === "Success") finish(change)
    return problemOf(cut)
  }
  const add = async (change: Change, proof: LoginProof) => {
    const exit = await connect({ payload: { proof }, reactivityKeys: [LOGINS_KEY] })
    if (exit._tag === "Success") finish(change)
    const failure = failureOf(exit)
    const isTaken = failure !== null && failure !== "other" && failure.reason === "taken"
    if (!isTaken || change.kind !== "phone") return problemOf(exit)
    setStep({ at: "taken", change })
    return null
  }

  useBack(step.at === "list" ? undefined : stop)

  if (step.at === "ownCode") {
    const own = logins.find((login) => login.kind === "phone")
    return (
      <CodeStep
        key="own"
        on="light"
        to={own?.label ?? "your phone"}
        onBack={stop}
        onAgain={async () => problemOf(await sendOwnCode({ payload: undefined }))}
        onDone={(code) => confirmed(step.change, { _tag: "OwnPhone", code })}
      />
    )
  }
  if (step.at === "newNumber") {
    return (
      <NumberStep
        on="light"
        title="Your new number"
        onBack={stop}
        onDone={async (phone) => {
          const exit = await sendCode({ payload: { phone } })
          if (exit._tag === "Success") setStep({ at: "newCode", change: step.change, phone })
          return problemOf(exit)
        }}
      />
    )
  }
  if (step.at === "newCode") {
    const { change, phone } = step
    return (
      <CodeStep
        key="new"
        on="light"
        to={phone}
        onBack={() => setStep({ at: "newNumber", change })}
        onAgain={async () => problemOf(await sendCode({ payload: { phone } }))}
        onDone={(code) => add(change, { _tag: "Phone", phone, code })}
      />
    )
  }
  if (step.at === "taken") {
    return (
      <Taken onOther={() => setStep({ at: "newNumber", change: step.change })} onLeave={stop} />
    )
  }

  const change = step.at === "list" ? null : step.change
  const confirming = change && confirmingLogin(logins, change)
  return (
    <SettingsScreen title="How you sign in" footer={done !== null && <Done text={done} />}>
      {AsyncResult.isFailure(result) && logins.length === 0 ? (
        <View style={{ alignItems: "flex-start" }}>
          <Text color={colors.soft}>Can't reach Tact right now.</Text>
          <LinkButton label="Try again" onPress={refresh} style={{ marginLeft: -8 }} />
        </View>
      ) : (
        logins.length > 0 && (
          <>
            {LoginKind.literals.map((kind) => (
              <LoginRow key={kind} kind={kind} logins={logins} onChange={start} />
            ))}
            <Text color={colors.soft} style={{ marginTop: 18 }}>
              {logins.length > 1
                ? "Only you see this. It never shows on your profile."
                : "This is your only way in. Connect another one, so you don't lose your account if you lose this one."}
            </Text>
          </>
        )
      )}

      {step.at === "ask" && change && confirming && (
        <Sheet
          title={questionFor(change)}
          action={
            confirming.kind === "phone"
              ? "Send code"
              : `Confirm with ${loginNames[confirming.kind]}`
          }
          keep={change.what === "connect" ? "Not now" : "Keep it as it is"}
          waiting={waiting}
          problem={problem}
          onClose={stop}
          onAction={() =>
            ask(async () => {
              if (confirming.kind === "phone") {
                const exit = await sendOwnCode({ payload: undefined })
                if (exit._tag === "Success") setStep({ at: "ownCode", change })
                return problemOf(exit)
              }
              const proof = await askProvider(confirming.kind)
              return proof === null ? null : confirmed(change, proof)
            })
          }
          text={explain(change, confirming)}
        />
      )}
      {step.at === "newProvider" && change && change.kind !== "phone" && (
        <NewProvider
          provider={change.kind}
          waiting={waiting}
          problem={problem}
          onClose={stop}
          onAction={(provider) =>
            ask(async () => {
              const proof = await askProvider(provider)
              return proof === null ? null : add(change, proof)
            })
          }
        />
      )}
    </SettingsScreen>
  )
}

/** Its own question, because two sign-in pages right after each other look like a mistake. */
function NewProvider({
  provider,
  onAction,
  ...sheet
}: {
  provider: Provider
  waiting: boolean
  problem: string | null
  onAction: (provider: Provider) => void
  onClose: () => void
}) {
  const name = loginNames[provider]
  return (
    <Sheet
      title="Thanks, it's you"
      action={`Continue with ${name}`}
      keep="Not now"
      waiting={sheet.waiting}
      problem={sheet.problem}
      onClose={sheet.onClose}
      onAction={() => onAction(provider)}
      text={`Now sign in to ${name} with the account you want to connect.`}
    />
  )
}

function LoginRow({
  kind,
  logins,
  onChange,
}: {
  kind: LoginKind
  logins: ReadonlyArray<Login>
  onChange: (change: Change) => void
}) {
  const login = logins.find((each) => each.kind === kind)
  // Without its key a provider can't be connected in this build.
  const canConnect = kind === "phone" || providers.some((provider) => provider === kind)
  if (login === undefined && !canConnect) return null
  const name = loginNames[kind]
  return (
    <View
      style={{
        minHeight: 76,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderBottomWidth: 1,
        borderColor: colors.hairline,
      }}
    >
      <LoginIcon kind={kind} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.strong }}>{name}</Text>
        <Text look="small" color={colors.soft}>
          {login?.label ?? "Not connected"}
        </Text>
      </View>
      {login === undefined ? (
        <LinkButton
          label="Connect"
          accessibilityLabel={`Connect ${name}`}
          onPress={() => onChange({ kind, what: "connect" })}
        />
      ) : (
        <>
          {kind === "phone" && (
            <LinkButton
              label="Change"
              accessibilityLabel="Change your number"
              onPress={() => onChange({ kind, what: "replace" })}
            />
          )}
          {logins.length > 1 && (
            <LinkButton
              label="Disconnect"
              accessibilityLabel={`Disconnect ${name}`}
              onPress={() => onChange({ kind, what: "disconnect" })}
            />
          )}
        </>
      )}
    </View>
  )
}

function Done({ text }: { text: string }) {
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ paddingVertical: 14, paddingHorizontal: 18, backgroundColor: colors.ink }}
    >
      <Text color={colors.white} style={{ textAlign: "center" }}>
        {text}
      </Text>
    </View>
  )
}

function Taken({ onOther, onLeave }: { onOther: () => void; onLeave: () => void }) {
  return (
    <Screen>
      <View style={{ gap: 14, marginTop: 40 }}>
        <Text look="big" accessibilityRole="header">
          This number is on another account
        </Text>
        <Text look="lead" color={colors.soft}>
          One number opens one account. If the other account is yours, sign out here and sign in
          with this number.
        </Text>
      </View>
      <View style={{ gap: 6 }}>
        <MainButton label="Use another number" onPress={onOther} />
        <LinkButton label="Leave it as it was" onPress={onLeave} style={{ alignSelf: "center" }} />
      </View>
    </Screen>
  )
}
