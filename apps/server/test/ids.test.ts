import { assert, describe, it } from "@effect/vitest"
import { ChatId, UserId } from "@tact/api"
import { Schema } from "effect"
import { newChatId, newUserId } from "../src/region.ts"

describe("ids", () => {
  it("say what they stand for, and take no other kind", () => {
    const isUser = Schema.is(UserId)
    assert.isTrue(isUser(newUserId()))
    assert.isFalse(isUser(newChatId()))
    assert.isFalse(Schema.is(ChatId)(newUserId()))
  })
})
