import { InboxEventJson } from "@tact/api"
import { Effect } from "effect"
import { expect, it } from "vitest"
import { readEvent } from "../src/readEvent.ts"

const id = "eu_chat_0b0e7a52-6c1b-4a53-9d5c-0d2f5f0d1a01"
const read = (event: unknown) =>
  Effect.runPromise(readEvent(InboxEventJson, "Inbox")(JSON.stringify(event)))

it("skips what only newer apps know, but not the start", async () => {
  expect(await read({ _tag: "ChatGone", id })).toEqual({ _tag: "ChatGone", id })
  expect(await read({ _tag: "Fireworks" })).toBeNull()
  expect(await read({ _tag: "ChatChanged", chat: "something else" })).toBeNull()
  await expect(read({ _tag: "Inbox", chats: "something else" })).rejects.toThrow()
  await expect(read("no event")).rejects.toThrow()
})
