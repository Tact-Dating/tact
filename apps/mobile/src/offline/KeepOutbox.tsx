import { RegistryContext, useAtomSet, useAtomValue } from "@effect/atom-react"
import { FaceCheckNeeded } from "@tact/api"
import { Cause, type Exit } from "effect"
import { useContext, useEffect, useRef } from "react"
import { accountProblem, failureOf } from "../account/problems.ts"
import { useTakeAnswer } from "../ahead.ts"
import { notifyAhead, profileAhead, seenByAhead, updateNeededAtom } from "../api.ts"
import { askWhoIAmAtom, sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { type Entry, withSaved } from "./actions.ts"
import { notSavedAtom, outboxAtom, tellOutcome } from "./outbox.ts"
import { runOutbox } from "./runOutbox.ts"
import { type Sent, sendAtom } from "./send.ts"
import { watch } from "./watch.ts"

/** Sends what people did, one after the other, for as long as someone is signed in. */
export function KeepOutbox() {
  const person = useAtomValue(sessionAtom)?.me.id
  // The new version of the app sends the rest.
  const updateNeeded = useAtomValue(updateNeededAtom)
  return person === undefined || updateNeeded ? null : <Send key={person} />
}

function Send() {
  const texts = useTexts()
  const registry = useContext(RegistryContext)
  const send = useAtomSet(sendAtom, { mode: "promiseExit" })
  const takeProfile = useTakeAnswer(profileAhead)
  const takeSeenBy = useTakeAnswer(seenByAhead)
  const takeNotify = useTakeAnswer(notifyAhead)
  const askWhoIAm = () => registry.update(askWhoIAmAtom, (times) => times + 1)

  const onSaved = ({ id }: Entry, sent: Sent) => {
    const { profile, seenBy, notify, me } = sent
    if (profile) takeProfile(profile)
    if (seenBy) takeSeenBy(seenBy)
    if (notify) takeNotify(notify)
    if (me) {
      const session = registry.get(sessionAtom)
      if (session) registry.set(sessionAtom, { ...session, me })
    }
    registry.update(outboxAtom, (all) => withSaved(all, id, Date.now()))
    tellOutcome(id, { _tag: "Saved", sent })
  }
  const onRefused = ({ id, action }: Entry, exit: Exit.Exit<unknown, unknown>) => {
    registry.update(outboxAtom, (all) => all.filter((entry) => entry.id !== id))
    const isAboutMe =
      action._tag === "SetName" ||
      (exit._tag === "Failure" && Cause.squash(exit.cause) instanceof FaceCheckNeeded)
    // It has the old name, or a moderator may have asked for a new check.
    if (isAboutMe) askWhoIAm()
    tellOutcome(id, { _tag: "Refused", exit })
    // The feed says that itself, and later it is no news to anyone.
    if (action._tag === "Like") return
    const failure = failureOf(exit)
    const isKnown = failure !== null && failure !== "other"
    registry.set(notSavedAtom, isKnown ? accountProblem(failure, texts) : texts.problems.notSaved)
  }
  const newest = useRef({ onSaved, onRefused })
  newest.current = { onSaved, onRefused }

  useEffect(
    () =>
      runOutbox({
        entries: () => registry.get(outboxAtom),
        onEntries: (listener) => registry.subscribe(outboxAtom, listener),
        send,
        watch,
        onSaved: (entry, sent) => newest.current.onSaved(entry, sent),
        onRefused: (entry, exit) => newest.current.onRefused(entry, exit),
      }),
    [registry, send],
  )
  return null
}
