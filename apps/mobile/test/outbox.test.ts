import { ChatId, type FeedPerson, UserId } from "@tact/api"
import { Exit } from "effect"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  type Action,
  type Entry,
  hiddenPeople,
  invitedChange,
  isWaiting,
  leftChats,
  withEntry,
  withSaved,
} from "../src/offline/actions.ts"
import type { Reach } from "../src/offline/reach.ts"
import { runOutbox } from "../src/offline/runOutbox.ts"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const person = (at: number) => UserId.make(`eu_user_a0000000-0000-4000-8000-00000000000${at}`)
const like = (at: number): Action => ({ _tag: "Like", id: person(at) })
const block = (at: number): Action => ({ _tag: "Block", id: person(at) })
const goodbye: Action = {
  _tag: "Goodbye",
  chat: ChatId.make("eu_chat_a0000000-0000-4000-8000-000000000003"),
  line: "noSpark" as never,
}
const lost = Exit.fail({ _tag: "RpcClientError" })

const setUp = (reach: Reach, answer: (action: Action) => Exit.Exit<string, unknown>) => {
  let entries: ReadonlyArray<Entry> = []
  const net = { reach, answer }
  const listeners = new Set<() => void>()
  const backs = new Set<(wasGone: boolean) => void>()
  const sent: Array<Action> = []
  const refused: Array<Action> = []
  const change = (next: ReadonlyArray<Entry>) => {
    entries = next
    for (const listener of listeners) listener()
  }
  const stop = runOutbox<string>({
    entries: () => entries,
    onEntries: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    send: async (action) => {
      sent.push(action)
      return net.answer(action)
    },
    watch: {
      now: () => net.reach,
      onBack: (listener) => {
        backs.add(listener)
        return () => backs.delete(listener)
      },
    },
    onSaved: ({ id }) => change(withSaved(entries, id, 1)),
    onRefused: ({ id, action }) => {
      refused.push(action)
      change(entries.filter((entry) => entry.id !== id))
    },
  })
  let count = 0
  return {
    net,
    sent,
    refused,
    stop,
    waiting: () => entries.filter(isWaiting).length,
    clear: () => change([]),
    add: (action: Action) => {
      count += 1
      change(withEntry(entries, { id: String(count), action, savedAt: null }))
    },
    back: () => {
      net.reach = "ok"
      for (const listener of backs) listener(true)
    },
  }
}

it("sends what waited once and in the same order when the internet is back", async () => {
  const box = setUp("noInternet", () => Exit.succeed("ok"))
  for (const action of [like(1), block(2), goodbye]) box.add(action)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(box.sent).toEqual([])
  box.back()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(box.sent).toEqual([like(1), block(2), goodbye])
  expect(box.waiting()).toBe(0)
})

it("keeps what got lost on the way and tries it again", async () => {
  const box = setUp("ok", () => lost)
  box.add(like(1))
  await vi.advanceTimersByTimeAsync(0)
  box.net.reach = "noInternet"
  await vi.advanceTimersByTimeAsync(60_000)
  expect(box.waiting()).toBe(1)
  box.net.answer = () => Exit.succeed("ok")
  box.back()
  await vi.advanceTimersByTimeAsync(0)
  expect(box.waiting()).toBe(0)
  expect(box.refused).toEqual([])
})

it("doesn't ask again after a no, and goes on with the rest", async () => {
  const box = setUp("ok", (action) =>
    action._tag === "Like" ? Exit.fail({ _tag: "LikeRefused" }) : Exit.succeed("ok"),
  )
  box.add(like(1))
  box.add(block(2))
  await vi.advanceTimersByTimeAsync(60_000)
  expect(box.sent).toEqual([like(1), block(2)])
  expect(box.refused).toEqual([like(1)])
})

it("sends nothing any more after signing out", async () => {
  const box = setUp("noInternet", () => Exit.succeed("ok"))
  box.add(like(1))
  box.stop()
  box.clear()
  box.back()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(box.sent).toEqual([])
})

it("hides people and chats at once, until someone is unblocked", () => {
  const entry = (id: string, action: Action): Entry => ({ id, action, savedAt: null })
  const all = [entry("1", block(1)), entry("2", goodbye)]
  expect([...hiddenPeople(all)]).toEqual([person(1)])
  expect(leftChats(all).size).toBe(1)
  // What was loaded before can still have them, so they stay hidden after that.
  const saved = withSaved(all, "1", 5)
  expect(hiddenPeople(saved).size).toBe(1)
  const again = withEntry(saved, entry("3", { _tag: "Unblock", id: person(1) }))
  expect(hiddenPeople(again).size).toBe(0)
})

it("takes someone off the list of those who joined once they got an answer", () => {
  const waiting = [1, 2].map((n) => ({ id: person(n) }) as FeedPerson)
  const after = (action: Action) => invitedChange(action)?.(waiting).map(({ id }) => id)
  expect(after(like(1))).toEqual([person(2)])
  expect(after({ _tag: "DismissInvited", id: person(2) })).toEqual([person(1)])
  expect(after(block(2))).toEqual([person(1)])
  expect(invitedChange(goodbye)).toBeNull()
})
