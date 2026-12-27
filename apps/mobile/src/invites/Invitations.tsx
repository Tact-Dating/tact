import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { FaceCheckNeeded, hasWithdrawn, type OpenedInvite } from "@tact/api"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import { usePathname, useRootNavigationState, useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { INVITED_KEY, inviterAtom, TactApi } from "../api.ts"
import { notSavedAtom, toldAtom } from "../offline/outbox.ts"
import { useKept } from "../offline/useReach.ts"
import { askWhoIAmAtom, sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { keepCode, keptCode } from "./keptCode.ts"
import { useLinkedCode } from "./linkedCode.ts"

/** In milliseconds. Until then the code waits on the phone. */
const AGAIN_AFTER = 5000

/**
 * For everyone who is signed up: opens the links of others, and shows who sent them. Whoever
 * has not passed the face check does that first, and the code waits for it.
 */
export function Invitations() {
  const texts = useTexts()
  const router = useRouter()
  const me = useAtomValue(sessionAtom)?.me
  const ready = useRootNavigationState()?.key !== undefined
  const tell = useAtomSet(toldAtom)
  /** How many links have come since the app was opened. */
  const [links, setLinks] = useState(0)
  useLinkedCode((code) => {
    keepCode(code)
    // What the last link did says nothing about this one.
    tell(null)
    setLinks((n) => n + 1)
  })
  const agrees = me !== undefined && !hasWithdrawn(me)
  const passed = me?.faceCheck.state === "passed"
  const sentToCheck = useRef(0)
  useEffect(() => {
    if (passed) sentToCheck.current = links
    if (!ready || !agrees || sentToCheck.current === links) return
    sentToCheck.current = links
    tell(texts.invite.faceFirst)
    router.push("/face-check")
  }, [ready, agrees, passed, links, tell, texts, router])
  if (!ready || !agrees || !passed) return null
  return <Open key={me.id} links={links} />
}

function Open({ links }: { links: number }) {
  const texts = useTexts()
  const router = useRouter()
  const path = usePathname()
  const open = useAtomSet(TactApi.mutation("OpenInvite"), { mode: "promiseExit" })
  const askWhoIAm = useAtomSet(askWhoIAmAtom)
  const tell = useAtomSet(toldAtom)
  const tellProblem = useAtomSet(notSavedAtom)
  /** They have just opened a link, so its sender is shown wherever they are. */
  const [asked, setAsked] = useState(false)

  const act = (opened: OpenedInvite) => {
    switch (opened._tag) {
      case "Inviter":
        return setAsked(true)
      case "Chat":
        return path === `/chat/${opened.id}`
          ? undefined
          : router.push({ pathname: "/chat/[id]", params: { id: opened.id } })
      case "Own":
        return tell(texts.invite.own)
      case "SaidHello":
        return tell(texts.invite.saidHello)
      case "Nobody":
        return tell(texts.invite.nobody)
    }
  }
  const newest = useRef({ act, unreachable: () => tellProblem(texts.problems.unreachable) })
  newest.current = { act, unreachable: () => tellProblem(texts.problems.unreachable) }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let isOver = false
    const send = async (isFirst: boolean) => {
      const code = keptCode()
      if (code === null) return
      const exit = await open({ payload: { code }, reactivityKeys: [INVITED_KEY] })
      // Another link has been opened in the meantime, and this one goes on with that.
      if (isOver) return
      if (exit._tag === "Success") {
        keepCode(null)
        return newest.current.act(exit.value)
      }
      if (Cause.squash(exit.cause) instanceof FaceCheckNeeded) {
        // A moderator may have asked for a new one.
        askWhoIAm((times) => times + 1)
        return router.push("/face-check")
      }
      if (isFirst && links > 0) newest.current.unreachable()
      timer = setTimeout(send, AGAIN_AFTER, false)
    }
    void send(true)
    return () => {
      isOver = true
      clearTimeout(timer)
    }
  }, [links, open, askWhoIAm, router])

  useKept(inviterAtom)
  const result = useAtomValue(inviterAtom)
  const isThere = AsyncResult.isSuccess(result) && result.value !== null
  // Whoever leaves the screen without an answer is asked again when the app opens next time.
  const shown = useRef(false)
  useEffect(() => {
    if (!isThere || !(asked || (path === "/" && !shown.current))) return
    shown.current = true
    setAsked(false)
    if (path !== "/inviter") router.push("/inviter")
  }, [isThere, asked, path, router])
  return null
}
