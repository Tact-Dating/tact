import { useAtom, useAtomSet } from "@effect/atom-react"
import { ADULT_AGE, ageOn, type LoginProof, type Me, type PhoneNumber } from "@tact/api"
import { useCallback, useState } from "react"
import { failureOf, problemOf } from "../account/problems.ts"
import { TactApi } from "../api.ts"
import { FaceCheck } from "../face/FaceCheck.tsx"
import { sessionAtom } from "../session.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { useBack } from "../useBack.ts"
import { Born } from "./Born.tsx"
import { CodeStep } from "./CodeStep.tsx"
import { NameStep } from "./NameStep.tsx"
import { NumberStep } from "./NumberStep.tsx"
import { SignIn } from "./SignIn.tsx"
import { localDay } from "./today.ts"
import { isTurnedAway, turnAway } from "./turnedAway.ts"
import { Welcome } from "./Welcome.tsx"
import { Who } from "./Who.tsx"
import { Young } from "./Young.tsx"

type Step =
  | { readonly at: "welcome" | "born" | "signIn" | "number" }
  | { readonly at: "code"; readonly phone: PhoneNumber }

/**
 * Everything between opening the app for the first time and using it. The steps
 * before signing in live on the phone. After that the server says what is missing.
 */
export function SignUp() {
  const [session, setSession] = useAtom(sessionAtom)
  const [tooYoung, setTooYoung] = useState(isTurnedAway)
  const [birthDate, setBirthDate] = useState<string | null>(null)

  const refuse = useCallback(() => {
    turnAway()
    setSession(null)
    setBirthDate(null)
    setTooYoung(true)
  }, [setSession])

  if (tooYoung) return <Young />
  if (session === null) {
    return (
      <BeforeSignIn
        birthDate={birthDate}
        onBirthDate={(date) => {
          // Someone too young never gets as far as the server, and neither does the date.
          if (ageOn(localDay(), date) < ADULT_AGE) refuse()
          else setBirthDate(date)
        }}
      />
    )
  }
  return <AfterSignIn me={session.me} birthDate={birthDate} onTooYoung={refuse} />
}

function BeforeSignIn({
  birthDate,
  onBirthDate,
}: {
  birthDate: string | null
  onBirthDate: (date: string) => void
}) {
  const texts = useTexts()
  const language = useLanguage()
  const [step, setStep] = useState<Step>({ at: "welcome" })
  const setSession = useAtomSet(sessionAtom)
  const signIn = useAtomSet(TactApi.mutation("SignIn"), { mode: "promiseExit" })
  const sendCode = useAtomSet(TactApi.mutation("SendCode"), { mode: "promiseExit" })

  const enter = async (proof: LoginProof) => {
    const exit = await signIn({ payload: { proof } })
    if (exit._tag === "Success") setSession(exit.value)
    return problemOf(exit, texts)
  }
  const send = async (phone: PhoneNumber) =>
    problemOf(await sendCode({ payload: { phone, language } }), texts)

  const goBack = {
    welcome: undefined,
    born: () => setStep({ at: "welcome" }),
    signIn: () => setStep({ at: birthDate === null ? "welcome" : "born" }),
    number: () => setStep({ at: "signIn" }),
    code: () => setStep({ at: "number" }),
  }[step.at]
  useBack(goBack)
  const back = goBack ?? (() => undefined)

  switch (step.at) {
    case "welcome":
      return (
        <Welcome
          onStart={() => setStep({ at: "born" })}
          onKnown={() => setStep({ at: "signIn" })}
        />
      )
    case "born":
      return (
        <Born
          known={birthDate}
          onBack={back}
          onDone={async (date) => {
            onBirthDate(date)
            setStep({ at: "signIn" })
            return null
          }}
        />
      )
    case "signIn":
      return <SignIn onBack={back} onProof={enter} onPhone={() => setStep({ at: "number" })} />
    case "number":
      return (
        <NumberStep
          on="dark"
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
          on="dark"
          to={step.phone}
          onBack={back}
          onAgain={() => send(step.phone)}
          onDone={(code) => enter({ _tag: "Phone", phone: step.phone, code })}
        />
      )
  }
}

function AfterSignIn({
  me,
  birthDate,
  onTooYoung,
}: {
  me: Me
  birthDate: string | null
  onTooYoung: () => void
}) {
  const texts = useTexts()
  const [session, setSession] = useAtom(sessionAtom)
  const [renaming, setRenaming] = useState(false)
  const [postponed, setPostponed] = useState(false)
  const saveBirthDate = useAtomSet(TactApi.mutation("SetBirthDate"), { mode: "promiseExit" })
  const saveName = useAtomSet(TactApi.mutation("SetName"), { mode: "promiseExit" })
  const saveMatching = useAtomSet(TactApi.mutation("SetMatching"), { mode: "promiseExit" })
  const signOut = useAtomSet(TactApi.mutation("SignOut"))

  const update = (me: Me) => {
    if (session) setSession({ ...session, me })
  }
  const leave = () => {
    signOut({ payload: undefined })
    setSession(null)
  }
  const keepBirthDate = async (date: string) => {
    const exit = await saveBirthDate({ payload: { birthDate: date } })
    const failure = failureOf(exit)
    if (failure !== null && failure !== "other" && failure.reason === "tooYoung") onTooYoung()
    if (exit._tag === "Success") update(exit.value)
    return problemOf(exit, texts)
  }

  // It belongs after the date of birth. Later the settings offer it.
  const checksFace = me.next === "name" && me.faceCheck.state !== "passed" && !postponed
  const onName = me.next === "name" || renaming
  useBack(me.next === "birthDate" ? leave : onName ? undefined : () => setRenaming(true))

  if (me.next === "birthDate") {
    return <Born known={birthDate} saveAtOnce onBack={leave} onDone={keepBirthDate} />
  }
  if (checksFace) {
    return <FaceCheck standing={me.faceCheck} onLater={() => setPostponed(true)} onDone={update} />
  }
  if (onName) {
    return (
      <NameStep
        known={me.name}
        onDone={async (name) => {
          const exit = await saveName({ payload: { name } })
          if (exit._tag === "Success") {
            update(exit.value)
            setRenaming(false)
          }
          return problemOf(exit, texts)
        }}
      />
    )
  }
  return (
    <Who
      onBack={() => setRenaming(true)}
      onDone={async (matching) => {
        const exit = await saveMatching({ payload: { matching } })
        if (exit._tag === "Success") update(exit.value)
        return problemOf(exit, texts)
      }}
    />
  )
}
