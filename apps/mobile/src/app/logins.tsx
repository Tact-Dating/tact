import { useAtomSet } from "@effect/atom-react"
import {
  type Login,
  LoginKind,
  type LoginProof,
  type OwnProof,
  type PhoneNumber,
  type Provider,
} from "@tact/api"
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
import { TextBar } from "../ui/Loading.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Screen } from "../ui/Screen.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Sheet } from "../ui/Sheet.tsx"
import { Slides } from "../ui/Slides.tsx"
import { useShapes } from "../ui/shapes.ts"
import { Text } from "../ui/Text.tsx"
import { surfaces } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"
import { useAsk } from "../useAsk.ts"
import { useBack } from "../useBack.ts"
import { useLoaded } from "../useLoaded.ts"

/** Asking first, then confirming it's them, then the new login if there is one. */
type Step =
  | { readonly at: "list" | "others" }
  | { readonly at: "ask" | "ownCode" | "newProvider" | "newNumber"; readonly change: Change }
  | { readonly at: "newCode"; readonly change: Change; readonly phone: PhoneNumber }
  | { readonly at: "taken"; readonly change: Change }

const ORDER = ["list", "ownCode", "newNumber", "newCode", "taken"] as const

const NONE: ReadonlyArray<Login> = []

const LIST: Step = { at: "list" }

export default function Logins() {
  const texts = useTexts()
  const language = useLanguage()
  const loaded = useLoaded(loginsAtom)
  const logins = loaded.value ?? NONE
  const [step, setStep] = useState<Step>(LIST)
  const [done, setDone] = useState<string | null>(null)
  const { waiting, problem, ask, forget } = useAsk()

  const sendOwnCode = useAtomSet(TactApi.mutation("SendOwnCode"), { mode: "promiseExit" })
  const confirm = useAtomSet(TactApi.mutation("ConfirmItsMe"), { mode: "promiseExit" })
  const sendCode = useAtomSet(TactApi.mutation("SendCode"), { mode: "promiseExit" })
  const connect = useAtomSet(TactApi.mutation("ConnectLogin"), { mode: "promiseExit" })
  const signOutOthers = useAtomSet(TactApi.mutation("SignOutOthers"), { mode: "promiseExit" })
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
        {!loaded.failed &&
          LoginKind.literals.map((kind) => (
            <LoginRow key={kind} kind={kind} logins={loaded.value} onChange={start} />
          ))}
        {loaded.value === undefined ? (
          <WhileLoading loaded={loaded} />
        ) : (
          <>
            <Text look="small" color="soft" style={{ marginTop: 18 }}>
              {logins.length > 1 ? texts.logins.onlyYou : texts.logins.onlyWay}
            </Text>
            <LinkButton
              label={texts.logins.others}
              onPress={() => {
                forget()
                setDone(null)
                setStep({ at: "others" })
              }}
              style={{ alignSelf: "flex-start", marginTop: 14, marginLeft: -8 }}
            />
          </>
        )}
      </SettingsScreen>
    )
  }

  const change = "change" in step ? step.change : null
  const confirming = change && confirmingLogin(logins, change)
  // These are sheets over the list.
  const isSheet = step.at === "ask" || step.at === "newProvider" || step.at === "others"
  const at = isSheet ? "list" : step.at
  return (
    <>
      <Slides order={ORDER} at={at}>
        {screen()}
      </Slides>
      {step.at === "others" && (
        <Sheet
          title={texts.logins.askOthers}
          action={texts.logins.others}
          keep={texts.logins.notNow}
          waiting={waiting}
          problem={problem}
          onClose={stop}
          onAction={() =>
            ask(async () => {
              const exit = await signOutOthers({ payload: undefined })
              if (exit._tag === "Success") {
                setDone(texts.logins.othersOut)
                setStep(LIST)
              }
              return problemOf(exit, texts)
            })
          }
          text={texts.logins.othersText}
        />
      )}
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
  /** Undefined until we know them. */
  logins: ReadonlyArray<Login> | undefined
  onChange: (change: Change) => void
}) {
  const texts = useTexts()
  const login = logins?.find((each) => each.kind === kind)
  const waits = useShapes(logins === undefined)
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
        borderColor: surfaces.white.line,
      }}
    >
      <LoginIcon kind={kind} />
      <View style={{ flex: 1 }}>
        <Text look="item">{name}</Text>
        {logins === undefined || waits ? (
          <View style={{ height: 20, justifyContent: "center" }}>
            <TextBar width={140} height={11} />
          </View>
        ) : (
          <Text look="small" color="soft">
            {login ? (login.label ?? texts.logins.hiddenEmail) : texts.logins.notConnected}
          </Text>
        )}
      </View>
      {logins === undefined ? null : login === undefined ? (
        <LinkButton
          label={texts.logins.connect}
          accessibilityLabel={`${texts.logins.connect}: ${name}`}
          onPress={() => onChange({ kind, what: "connect" })}
        />
      ) : (
        <>
          {kind === "phone" && (
            <LinkButton
              label={texts.logins.change}
              accessibilityLabel={texts.logins.changeNumber}
              onPress={() => onChange({ kind, what: "replace" })}
            />
          )}
          {logins.length > 1 && (
            <LinkButton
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
    <View accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Paper surface="butter" seed={13} style={{ paddingVertical: 14, paddingHorizontal: 18 }}>
        <Text style={{ textAlign: "center" }}>{text}</Text>
      </Paper>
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
        <Text look="lead" color="soft">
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
