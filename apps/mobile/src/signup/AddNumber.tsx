import { useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  type Login,
  type Me,
  type PhoneNumber,
  type PhoneProof,
  Provider,
  type ReportReason,
  type SignedIn,
} from "@tact/api"
import type { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"
import { failureOf, problemOf } from "../account/problems.ts"
import { LOGINS_KEY, loginsAtom, TactApi } from "../api.ts"
import { BannedLogin } from "../safety/BannedLogin.tsx"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { Slides } from "../ui/Slides.tsx"
import { useAsk } from "../useAsk.ts"
import { useBack } from "../useBack.ts"
import { CodeStep } from "./CodeStep.tsx"
import { NumberStep } from "./NumberStep.tsx"
import { TakenNumber } from "./TakenNumber.tsx"

const ORDER = ["number", "code", "taken", "banned"] as const

type Step =
  | { readonly at: "number" }
  | { readonly at: "banned"; readonly rule: ReportReason | null }
  | { readonly at: "code"; readonly phone: PhoneNumber }
  | { readonly at: "taken"; readonly proof: PhoneProof }

/** For whoever came with Google or Apple. Every account needs a number. */
export function AddNumber({
  onLeave,
  onDone,
  onSwitched,
}: {
  onLeave: () => void
  onDone: (me: Me) => void
  /** The number had an account already, and they went on with that one. */
  onSwitched: (signedIn: SignedIn) => void
}) {
  const texts = useTexts()
  const language = useLanguage()
  const [step, setStep] = useState<Step>({ at: "number" })
  const logins = AsyncResult.getOrElse(useAtomValue(loginsAtom), (): ReadonlyArray<Login> => [])
  const provider = Provider.literals.find((kind) => logins.some((login) => login.kind === kind))
  const { waiting, problem, ask, forget } = useAsk()
  const sendCode = useAtomSet(TactApi.mutation("SendCode"), { mode: "promiseExit" })
  const setPhone = useAtomSet(TactApi.mutation("SetPhone"), { mode: "promiseExit" })
  const switchAccount = useAtomSet(TactApi.mutation("SwitchAccount"), { mode: "promiseExit" })

  const reasonOf = (exit: Exit.Exit<unknown, unknown>) => {
    const failure = failureOf(exit)
    return failure === null || failure === "other" ? null : failure.reason
  }
  const send = async (phone: PhoneNumber) => {
    const exit = await sendCode({ payload: { phone, language } })
    // The usual words say to sign in another way, and here there is none.
    return reasonOf(exit) === "unavailable" ? texts.number.notNow : problemOf(exit, texts)
  }
  const add = async (proof: PhoneProof) => {
    const exit = await setPhone({ payload: { proof }, reactivityKeys: [LOGINS_KEY] })
    if (exit._tag === "Success") onDone(exit.value)
    const failure = failureOf(exit)
    const { reason = null, rule = null } = failure === null || failure === "other" ? {} : failure
    if (reason !== "taken" && reason !== "banned") return problemOf(exit, texts)
    setStep(reason === "taken" ? { at: "taken", proof } : { at: "banned", rule })
    return null
  }

  const toNumber = () => {
    forget()
    setStep({ at: "number" })
  }
  const back = {
    number: onLeave,
    code: toNumber,
    taken: () => {
      forget()
      if (step.at === "taken") setStep({ at: "code", phone: step.proof.phone })
    },
    banned: toNumber,
  }[step.at]
  useBack(back)

  const screen = () => {
    switch (step.at) {
      case "number":
        return (
          <NumberStep
            text={texts.number.why}
            onBack={back}
            onDone={async (phone) => {
              const problem = await send(phone)
              if (problem === null) setStep({ at: "code", phone })
              return problem
            }}
          />
        )
      case "code":
        return (
          <CodeStep
            to={step.phone}
            onBack={back}
            onAgain={() => send(step.phone)}
            onDone={(code) => add({ _tag: "Phone", phone: step.phone, code })}
          />
        )
      case "taken":
        return (
          <TakenNumber
            text={[
              texts.number.taken,
              ...(provider === undefined ? [] : [texts.number.addsLogin(provider)]),
            ].join(" ")}
            best={{
              label: texts.number.openOther,
              onPress: () =>
                ask(async () => {
                  const exit = await switchAccount({
                    payload: { proof: step.proof },
                    reactivityKeys: [LOGINS_KEY],
                  })
                  if (exit._tag === "Success") onSwitched(exit.value)
                  return problemOf(exit, texts)
                }),
            }}
            other={{ label: texts.logins.otherNumber, onPress: toNumber }}
            waiting={waiting && texts.loading.signIn}
            problem={problem}
            onBack={back}
          />
        )
      case "banned":
        return <BannedLogin rule={step.rule} onBack={back} />
    }
  }
  return (
    <Slides order={ORDER} at={step.at}>
      {screen()}
    </Slides>
  )
}
