import { useAtomSet } from "@effect/atom-react"
import { Language } from "@tact/api"
import type { DeletionAnswer, DeletionCode } from "@tact/api/moderation"
import { useId, useState } from "react"
import { addressOf, goTo } from "./address.ts"
import { LOG, Moderation, QUEUE } from "./api.ts"
import { deletionEmails } from "./deletionEmails.ts"
import { nameOfLanguage } from "./reads.ts"
import { Button } from "./ui/button.tsx"
import {
  Chip,
  Foot,
  Heading,
  Input,
  Label,
  Page,
  Problem,
  Slip,
  Text,
  Title,
  Top,
} from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"

/** What the moderator reads about a code, and which email goes with it. */
const sent: Record<DeletionCode["result"], readonly [string, string]> = {
  texted: ["The code is on its way", "We texted it to the phone. Answer the email with this:"],
  email: [
    "Now send them this code",
    "Write a new email to exactly the address above. Don’t answer theirs, because anyone can write in someone else’s name.",
  ],
  nobody: [
    "Nobody signs in with that",
    "Don’t tell them, because then anyone could find out who is on Tact. Answer with this:",
  ],
  unreadable: [
    "This is no number we can text",
    "Look for typing mistakes. A number from another country needs its country code.",
  ],
  tooSoon: ["They just got a code", "Wait ten minutes before you send another one."],
  notSent: ["The text didn’t go out", "Nothing was sent. Try again a little later."],
}

const answered: Record<Exclude<DeletionAnswer, "deleted">, readonly [string, string]> = {
  wrongCode: [
    "The code is wrong",
    "Nothing is deleted. Look whether you copied it right. If you did, answer with this:",
  ],
  codeExpired: [
    "This code doesn’t work any more",
    "It is older than 7 days, was wrong five times, or went to another number or address. Answer with this:",
  ],
  nobody: [
    "Nobody signs in with that",
    "Use the same number or address as when you sent the code. The account may also be deleted already.",
  ],
}

/** For who asks by email. Nobody can delete someone else's account, because of the code. */
export function DeletePage({ step }: { step: "code" | undefined }) {
  const send = useAtomSet(Moderation.mutation("SendDeletionCode"), { mode: "promiseExit" })
  const remove = useAtomSet(Moderation.mutation("DeleteAccountFor"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  const fields = useId()
  const [login, setLogin] = useState("")
  const [language, setLanguage] = useState<Language>("pl")
  const [code, setCode] = useState("")
  const [answer, setAnswer] = useState<DeletionCode | null>(null)
  const [end, setEnd] = useState<DeletionAnswer | null>(null)
  const emails = deletionEmails[language]
  const isEmail = login.includes("@")
  const isLoginReady = login.trim().length >= 5

  if (step === "code" && end === "deleted") {
    return (
      <Page className="pb-8">
        <Top back={addressOf({ at: "find" })} />
        <Title>The account is deleted</Title>
        <Text>Tell them, so that they don’t have to wait:</Text>
        <Email text={emails.deleted} language={language} onLanguage={setLanguage} />
        <Button asChild className="mt-2">
          <a href={addressOf({ at: "find" })}>Done</a>
        </Button>
      </Page>
    )
  }

  const loginField = (
    <label htmlFor={`${fields}login`} className="flex flex-col gap-1.5 text-sm text-soft">
      Their phone number, or the address they use with Google or Apple
      <Input
        id={`${fields}login`}
        value={login}
        autoComplete="off"
        maxLength={320}
        disabled={waiting}
        onChange={(event) => {
          setLogin(event.target.value)
          setAnswer(null)
          setEnd(null)
        }}
      />
    </label>
  )

  if (step === "code") {
    return (
      <Page>
        <Top back={addressOf({ at: "delete" })} />
        <Title>Which code did they send back?</Title>
        {loginField}
        <label htmlFor={`${fields}code`} className="flex flex-col gap-1.5 text-sm text-soft">
          The six digits from their email
          <Input
            id={`${fields}code`}
            value={code}
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            disabled={waiting}
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, ""))
              setEnd(null)
            }}
          />
        </label>
        {end !== null && end !== "deleted" && (
          <Answer words={answered[end]}>
            {end !== "nobody" && (
              <Email text={emails.wrongCode} language={language} onLanguage={setLanguage} />
            )}
          </Answer>
        )}
        <Foot>
          <Problem text={problem} />
          <Text>Everything goes at once: profile, photos and chats. Nobody can get it back.</Text>
          <Button
            variant="danger"
            disabled={waiting || !isLoginReady || code.length !== 6}
            onClick={() =>
              void decide(
                () => remove({ payload: { login, code }, reactivityKeys: [LOG, QUEUE] }),
                setEnd,
              )
            }
          >
            Delete the account for good
          </Button>
        </Foot>
      </Page>
    )
  }

  const email =
    answer?.code != null
      ? emails.withCode(answer.code)
      : answer?.result === "texted"
        ? emails.texted
        : answer?.result === "nobody"
          ? isEmail
            ? emails.nobody
            : emails.texted
          : null
  return (
    <Page className="pb-8">
      <Top back={addressOf({ at: "find" })} />
      <Title>Delete an account</Title>
      <Text>
        Someone asks for it by email. First we check that the account is theirs: a code goes to the
        phone or the mailbox they sign in with, and they send it back to us.
      </Text>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setAnswer(null)
          void decide(
            () => send({ payload: { login, language }, reactivityKeys: [LOG] }),
            setAnswer,
          )
        }}
      >
        {loginField}
        {answer === null && (
          <div className="flex flex-col gap-2">
            <Label>The language they write in</Label>
            <Languages language={language} onLanguage={setLanguage} />
          </div>
        )}
        <Problem text={problem} />
        {(answer === null || answer.result === "notSent") && (
          <Button type="submit" disabled={waiting || !isLoginReady}>
            {isEmail ? "Make a code for this address" : "Text a code to this number"}
          </Button>
        )}
      </form>
      {answer !== null && (
        <Answer words={wordsOf(answer, isEmail)}>
          {email !== null && <Email text={email} language={language} onLanguage={setLanguage} />}
        </Answer>
      )}
      <Button
        variant={answer?.result === "texted" || answer?.result === "email" ? "line" : "link"}
        className="self-start"
        onClick={() => goTo({ at: "delete", step: "code" })}
      >
        They sent a code back
      </Button>
    </Page>
  )
}

/** Whoever reads the mailbox may know that it has no account. About a number, anyone could ask. */
const wordsOf = ({ result }: DeletionCode, isEmail: boolean): readonly [string, string] =>
  result === "nobody" && isEmail
    ? [
        sent.nobody[0],
        "Write a new email to exactly the address above. Don’t answer theirs, because anyone can write in someone else’s name.",
      ]
    : sent[result]

const Answer = ({
  words: [title, text],
  children,
}: {
  words: readonly [string, string]
  children?: React.ReactNode
}) => (
  <section aria-live="polite" className="flex animate-come flex-col gap-3">
    <Heading>{title}</Heading>
    <Text>{text}</Text>
    {children}
  </section>
)

const Languages = ({
  language,
  onLanguage,
}: {
  language: Language
  onLanguage: (language: Language) => void
}) => (
  <div className="flex flex-wrap gap-2">
    {Language.literals.map((each) => (
      <Chip key={each} on={each === language} onClick={() => onLanguage(each)}>
        {nameOfLanguage(each)}
      </Chip>
    ))}
  </div>
)

/** An email to copy. We can't send any from here. */
function Email({
  text,
  language,
  onLanguage,
}: {
  text: string
  language: Language
  onLanguage: (language: Language) => void
}) {
  const [copied, setCopied] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-3">
      <Languages language={language} onLanguage={onLanguage} />
      <Slip>
        <p lang={language} className="whitespace-pre-line select-all">
          {text}
        </p>
      </Slip>
      <Button
        variant="line"
        className="self-start"
        onClick={() =>
          // Without the right to the clipboard, a tap on the text still selects all of it.
          void navigator.clipboard.writeText(text).then(
            () => setCopied(text),
            () => setCopied(null),
          )
        }
      >
        {copied === text ? "Copied" : "Copy the email"}
      </Button>
    </div>
  )
}
