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
  loginName,
  questionFor,
} from "../account/changes.ts"
import { failureOf, problemOf } from "../account/problems.ts"
import { LOGINS_KEY, loginsAtom, TactApi } from "../api.ts"
import { CodeStep } from "../signup/CodeStep.tsx"
import { NumberStep } from "../signup/NumberStep.tsx"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { LoginIcon } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Sheet } from "../ui/Sheet.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { useBack } from "../useBack.ts"

/** Asking first, then confirming it's them, then the new login if there is one. */
type Step =
  | { readonly at: "list" }
  | { readonly at: "ask" | "ownCode" | "newProvider" | "newNumber"; readonly change: Change }
  | { readonly at: "newCode"; readonly change: Change; readonly phone: PhoneNumber }
  | { readonly at: "taken"; readonly change: Change }

const ORDER = ["list", "ownCode", "newNumber", "newCode", "taken"] as const

const LIST: Step = { at: "list" }

export default function Logins() {
  const texts = useTexts()
  const language = useLanguage()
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
    setDone(doneText(change, texts))
    setStep(LIST)
  }

  const confirmed = async (change: Change, proof: OwnProof) => {
    const exit = await confirm({ payload: { proof } })
    if (exit._tag === "Failure") return problemOf(exit, texts)
    if (change.what !== "disconnect") {
      setStep({ at: change.kind === "phone" ? "newNumber" : "newProvider", change })
      return null
    }
    const cut = await disconnect({ payload: { kind: change.kind }, reactivityKeys: [LOGINS_KEY] })
    if (cut._tag === "Success") finish(change)
    return problemOf(cut, texts)
  }
  const add = async (change: Change, proof: LoginProof) => {
    const exit = await connect({ payload: { proof }, reactivityKeys: [LOGINS_KEY] })
    if (exit._tag === "Success") finish(change)
    const failure = failureOf(exit)
    const isTaken = failure !== null && failure !== "other" && failure.reason === "taken"
    if (!isTaken || change.kind !== "phone") return problemOf(exit, texts)
    setStep({ at: "taken", change })
    return null
  }

  useBack(step.at === "list" ? undefined : stop)

  const screen = () => {
    if (step.at === "ownCode") {
      const own = logins.find((login) => login.kind === "phone")
      return (
        <CodeStep
          key="own"
          to={own?.label ?? texts.logins.yourPhone}
          onBack={stop}
          onAgain={async () => problemOf(await sendOwnCode({ payload: { language } }), texts)}
          onDone={(code) => confirmed(step.change, { _tag: "OwnPhone", code })}
        />
      )
    }
    if (step.at === "newNumber") {
      return (
        <NumberStep
          title={texts.number.newTitle}
          onBack={stop}
          onDone={async (phone) => {
            const exit = await sendCode({ payload: { phone, language } })
            if (exit._tag === "Success") setStep({ at: "newCode", change: step.change, phone })
            return problemOf(exit, texts)
          }}
        />
      )
    }
    if (step.at === "newCode") {
      const { change, phone } = step
      return (
        <CodeStep
          key="new"
          to={phone}
          onBack={() => setStep({ at: "newNumber", change })}
          onAgain={async () => problemOf(await sendCode({ payload: { phone, language } }), texts)}
          onDone={(code) => add(change, { _tag: "Phone", phone, code })}
        />
      )
    }
    if (step.at === "taken") {
      return (
        <Taken onOther={() => setStep({ at: "newNumber", change: step.change })} onLeave={stop} />
      )
    }

    return (
      <SettingsScreen title={texts.logins.title} footer={done !== null && <Done text={done} />}>
        {AsyncResult.isFailure(result) && logins.length === 0 ? (
          <View style={{ alignItems: "flex-start" }}>
            <Text color={colors.quiet}>{texts.common.unreachable}</Text>
            <LinkButton
              label={texts.common.tryAgain}
              onPress={refresh}
              style={{ marginLeft: -8 }}
            />
          </View>
        ) : (
          logins.length > 0 && (
            <>
              {LoginKind.literals.map((kind) => (
                <LoginRow key={kind} kind={kind} logins={logins} onChange={start} />
              ))}
              <Text look="small" color={colors.quiet} style={{ marginTop: 18 }}>
                {logins.length > 1 ? texts.logins.onlyYou : texts.logins.onlyWay}
              </Text>
            </>
          )
        )}
      </SettingsScreen>
    )
  }

  const change = step.at === "list" ? null : step.change
  const confirming = change && confirmingLogin(logins, change)
  // These two are sheets over the list.
  const at = step.at === "ask" || step.at === "newProvider" ? "list" : step.at
  return (
    <>
      <Slides order={ORDER} at={at}>
        {screen()}
      </Slides>
      {step.at === "ask" && change && confirming && (
        <Sheet
          title={questionFor(change, texts)}
          action={
            confirming.kind === "phone"
              ? texts.number.send
              : texts.logins.confirmWith(confirming.kind)
          }
          keep={change.what === "connect" ? texts.logins.notNow : texts.logins.keepIt}
          waiting={waiting}
          problem={problem}
          onClose={stop}
          onAction={() =>
            ask(async () => {
              if (confirming.kind === "phone") {
                const exit = await sendOwnCode({ payload: { language } })
                if (exit._tag === "Success") setStep({ at: "ownCode", change })
                return problemOf(exit, texts)
              }
              const proof = await askProvider(confirming.kind)
              return proof === null ? null : confirmed(change, proof)
            })
          }
          text={explain(change, confirming, texts)}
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
    </>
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
  const texts = useTexts()
  return (
    <Sheet
      title={texts.logins.itsYou}
      action={texts.signIn.with(provider)}
      keep={texts.logins.notNow}
      waiting={sheet.waiting}
      problem={sheet.problem}
      onClose={sheet.onClose}
      onAction={() => onAction(provider)}
      text={texts.logins.nowTheNewOne(provider)}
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
  const texts = useTexts()
  const login = logins.find((each) => each.kind === kind)
  // Without its key a provider can't be connected in this build.
  const canConnect = kind === "phone" || providers.some((provider) => provider === kind)
  if (login === undefined && !canConnect) return null
  const name = loginName(kind, texts)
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
        <Text look="label">{name}</Text>
        <Text look="small" color={colors.quiet}>
          {login ? (login.label ?? texts.logins.hiddenEmail) : texts.logins.notConnected}
        </Text>
      </View>
      {login === undefined ? (
        <LinkButton
          underlined
          label={texts.logins.connect}
          accessibilityLabel={`${texts.logins.connect}: ${name}`}
          onPress={() => onChange({ kind, what: "connect" })}
        />
      ) : (
        <>
          {kind === "phone" && (
            <LinkButton
              underlined
              label={texts.logins.change}
              accessibilityLabel={texts.logins.changeNumber}
              onPress={() => onChange({ kind, what: "replace" })}
            />
          )}
          {logins.length > 1 && (
            <LinkButton
              underlined
              label={texts.logins.disconnect}
              accessibilityLabel={`${texts.logins.disconnect}: ${name}`}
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
      style={{
        paddingVertical: 14,
        paddingHorizontal: 18,
        borderRadius: 20,
        backgroundColor: colors.bubble,
      }}
    >
      <Text style={{ textAlign: "center" }}>{text}</Text>
    </View>
  )
}

function Taken({ onOther, onLeave }: { onOther: () => void; onLeave: () => void }) {
  const texts = useTexts()
  return (
    <Screen>
      <View style={{ gap: 14, marginTop: 14 }}>
        <Text look="title" accessibilityRole="header">
          {texts.logins.takenTitle}
        </Text>
        <Text look="lead" color={colors.soft}>
          {texts.logins.takenText}
        </Text>
      </View>
      <View style={{ gap: 6 }}>
        <MainButton label={texts.logins.otherNumber} onPress={onOther} />
        <LinkButton
          label={texts.logins.leaveIt}
          onPress={onLeave}
          style={{ alignSelf: "center" }}
        />
      </View>
    </Screen>
  )
}
