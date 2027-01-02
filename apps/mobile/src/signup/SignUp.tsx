import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  ADULT_AGE,
  ageOn,
  type Login,
  type LoginProof,
  type Me,
  type PhoneNumber,
  type ReportReason,
} from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { type ComponentProps, useCallback, useState } from "react"
import { DeleteAccount } from "../account/DeleteAccount.tsx"
import { failureOf, problemOf } from "../account/problems.ts"
import { loginsAtom, TactApi } from "../api.ts"
import { FaceCheck } from "../face/FaceCheck.tsx"
import { InvitationStep } from "../invites/InvitationStep.tsx"
import { keepCode, keptCode } from "../invites/keptCode.ts"
import { useLinkedCode } from "../invites/linkedCode.ts"
import { useKeptCode } from "../invites/useKeptCode.ts"
import { type LegalText, ReadLegal } from "../legal/Legal.tsx"
import { ProfileSetup } from "../profile/ProfileSetup.tsx"
import { BannedLogin } from "../safety/BannedLogin.tsx"
import { sessionAtom } from "../session.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { ScreenCorner } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { useBack } from "../useBack.ts"
import { AddNumber } from "./AddNumber.tsx"
import { Born } from "./Born.tsx"
import { CodeStep } from "./CodeStep.tsx"
import { NameStep } from "./NameStep.tsx"
import { NumberStep } from "./NumberStep.tsx"
import { SignIn } from "./SignIn.tsx"
import { hasSeenPages, rememberPages } from "./seenPages.ts"
import { localDay } from "./today.ts"
import { isTurnedAway, turnAway } from "./turnedAway.ts"
import { Welcome } from "./Welcome.tsx"
import { WelcomePages } from "./WelcomePages.tsx"
import { Who } from "./Who.tsx"
import { Young } from "./Young.tsx"

const PARTS = ["before", "after", "young"] as const
const BEFORE = [
  "welcome",
  "invitation",
  "pages",
  "born",
  "signIn",
  "reading",
  "number",
  "code",
  "banned",
] as const
const AFTER = ["birthDate", "phone", "face", "name", "who", "profile"] as const

type Step =
  | { readonly at: "welcome" | "invitation" | "pages" | "born" | "signIn" | "number" }
  | { readonly at: "reading"; readonly which: LegalText }
  | { readonly at: "banned"; readonly rule: ReportReason | null }
  | { readonly at: "code"; readonly phone: PhoneNumber }

/**
 * Everything between opening the app for the first time and using it. The steps
 * before signing in live on the phone. After that the server says what is missing.
 */
export function SignUp() {
  const [session, setSession] = useAtom(sessionAtom)
  const [tooYoung, setTooYoung] = useState(isTurnedAway)
  const [birthDate, setBirthDate] = useState<string | null>(null)
  const [byPhone, setByPhone] = useState(false)

  const refuse = useCallback(() => {
    turnAway()
    setSession(null)
    setBirthDate(null)
    setTooYoung(true)
  }, [setSession])

  return (
    <Slides order={PARTS} at={tooYoung ? "young" : session === null ? "before" : "after"}>
      {tooYoung ? (
        <Young />
      ) : session === null ? (
        <BeforeSignIn
          birthDate={birthDate}
          onProof={(proof) => setByPhone(proof._tag === "Phone")}
          onBirthDate={(date) => {
            // Someone too young never gets as far as the server, and neither does the date.
            const adult = ageOn(localDay(), date) >= ADULT_AGE
            if (adult) setBirthDate(date)
            else refuse()
            return adult
          }}
        />
      ) : (
        <AfterSignIn
          me={session.me}
          birthDate={birthDate}
          byPhone={byPhone}
          onTooYoung={refuse}
          onDeleted={() => setBirthDate(null)}
        />
      )}
    </Slides>
  )
}

function BeforeSignIn({
  birthDate,
  onProof,
  onBirthDate,
}: {
  birthDate: string | null
  onProof: (proof: LoginProof) => void
  /** Says whether they are old enough to go on. */
  onBirthDate: (date: string) => boolean
}) {
  const texts = useTexts()
  const language = useLanguage()
  const [step, setStep] = useState<Step>({ at: "welcome" })
  const setSession = useAtomSet(sessionAtom)
  const signIn = useAtomSet(TactApi.mutation("SignIn"), { mode: "promiseExit" })
  const sendCode = useAtomSet(TactApi.mutation("SendCode"), { mode: "promiseExit" })

  useLinkedCode((code) => {
    keepCode(code)
    // Whoever is signing in already goes on with that, and the code goes along.
    const isEarly = step.at === "welcome" || step.at === "invitation" || step.at === "born"
    if (isEarly) setStep({ at: "invitation" })
  })

  const enter = async (proof: LoginProof) => {
    onProof(proof)
    const exit = await signIn({ payload: { proof } })
    if (exit._tag === "Success") setSession(exit.value)
    const failure = failureOf(exit)
    if (failure !== null && failure !== "other" && failure.reason === "banned") {
      setStep({ at: "banned", rule: failure.rule ?? null })
      return null
    }
    return problemOf(exit, texts)
  }
  const send = async (phone: PhoneNumber) =>
    problemOf(await sendCode({ payload: { phone, language } }), texts)

  /** What someone new sees next. Whoever has an account never gets here. */
  const goOn = () => setStep({ at: hasSeenPages() ? "born" : "pages" })
  const toStart = () => setStep({ at: keptCode() === null ? "welcome" : "invitation" })

  const goBack = {
    welcome: undefined,
    /** These two have their own way back, from page to page. */
    pages: undefined,
    reading: undefined,
    invitation: () => setStep({ at: "welcome" }),
    born: toStart,
    signIn: () => setStep({ at: birthDate === null ? "welcome" : "born" }),
    number: () => setStep({ at: "signIn" }),
    code: () => setStep({ at: "number" }),
    banned: () => setStep({ at: "signIn" }),
  }[step.at]
  useBack(goBack)
  const back = goBack ?? (() => undefined)

  const screen = () => {
    switch (step.at) {
      case "welcome":
        return (
          <Welcome
            onStart={goOn}
            onInvited={() => setStep({ at: "invitation" })}
            onKnown={() => setStep({ at: "signIn" })}
          />
        )
      case "invitation":
        return (
          <InvitationStep
            // A link can bring another code while this is open.
            key={keptCode()}
            onBack={back}
            onDone={(code) => {
              keepCode(code)
              goOn()
            }}
          />
        )
      case "pages":
        return (
          <WelcomePages
            leave={texts.pages.skip}
            end={texts.pages.start}
            onBack={toStart}
            onDone={() => {
              rememberPages()
              setStep({ at: "born" })
            }}
          />
        )
      case "born":
        return (
          <Born
            known={birthDate}
            onBack={back}
            onDone={async (date) => {
              if (onBirthDate(date)) setStep({ at: "signIn" })
              return null
            }}
          />
        )
      case "signIn":
        return (
          <SignIn
            onBack={back}
            onProof={enter}
            onPhone={() => setStep({ at: "number" })}
            onRead={(which) => setStep({ at: "reading", which })}
          />
        )
      case "reading":
        return <ReadLegal first={step.which} onClose={() => setStep({ at: "signIn" })} />
      case "number":
        return (
          <NumberStep
            onBack={back}
            onDone={async (phone) => {
              const problem = await send(phone)
              if (problem === null) setStep({ at: "code", phone })
              return problem
            }}
          />
        )
      case "banned":
        return <BannedLogin rule={step.rule} onBack={back} />
      case "code":
        return (
          <CodeStep
            to={step.phone}
            onBack={back}
            onAgain={() => send(step.phone)}
            onDone={(code) => enter({ _tag: "Phone", phone: step.phone, code })}
          />
        )
    }
  }
  return (
    <Slides order={BEFORE} at={step.at}>
      {screen()}
    </Slides>
  )
}

/** The steps, with a way to delete the account for someone who stops halfway. */
function AfterSignIn({
  onDeleted,
  ...steps
}: ComponentProps<typeof Steps> & { onDeleted: () => void }) {
  const texts = useTexts()
  const logins = AsyncResult.getOrElse(useAtomValue(loginsAtom), (): ReadonlyArray<Login> => [])
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <ScreenCorner
        value={<LinkButton label={texts.deleting.title} onPress={() => setDeleting(true)} />}
      >
        <Steps {...steps} />
      </ScreenCorner>
      {deleting && (
        <DeleteAccount logins={logins} onClose={() => setDeleting(false)} onDeleted={onDeleted} />
      )}
    </>
  )
}

function Steps({
  me,
  birthDate,
  byPhone,
  onTooYoung,
}: {
  me: Me
  birthDate: string | null
  /** Whether they just signed in with their number, so that nothing asks for it. */
  byPhone: boolean
  onTooYoung: () => void
}) {
  const texts = useTexts()
  const [session, setSession] = useAtom(sessionAtom)
  useKeptCode(me)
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
  const at =
    me.next === "birthDate"
      ? "birthDate"
      : me.next === "phone"
        ? "phone"
        : checksFace
          ? "face"
          : onName
            ? "name"
            : me.next === "matching"
              ? "who"
              : "profile"
  useBack(at === "birthDate" ? leave : at === "who" ? () => setRenaming(true) : undefined)

  const screen = () => {
    if (at === "birthDate") {
      return <Born known={birthDate} saveAtOnce onBack={leave} onDone={keepBirthDate} />
    }
    if (at === "phone") {
      return <AddNumber onLeave={leave} onDone={update} onSwitched={setSession} />
    }
    if (at === "face") {
      return (
        <FaceCheck
          standing={me.faceCheck}
          decision={me.decision}
          onAppealed={update}
          onLater={() => setPostponed(true)}
          onDone={update}
        />
      )
    }
    if (at === "name") {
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
    if (at === "profile") return <ProfileSetup onDone={update} />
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
  // A date chosen before signing in is only being sent, while this part still moves
  // in. So it gives way to the next step without a movement of its own.
  const sendsDate = at === "birthDate" && birthDate !== null
  return (
    <Slides order={AFTER} at={sendsDate ? (byPhone ? "face" : "phone") : at}>
      {screen()}
    </Slides>
  )
}
