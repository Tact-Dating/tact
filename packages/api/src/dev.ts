/**
 * Test users and calls for local development. Only the development server and
 * the development build of the app import this file.
 */
import { Rpc, RpcGroup } from "effect/rpc"
import { Authentication } from "./auth.ts"
import { ChatSummary, type Person, UserId } from "./chat.ts"
import { TactRpcs } from "./rpcs.ts"

export interface TestUser extends Person {
  readonly token: string
}

const testUser = (name: string): TestUser => {
  const id = `test-user-${name.toLowerCase()}`
  return { id: UserId.make(id), name, token: id }
}

export const TEST_USERS = [testUser("Ania"), testUser("Marek")] as const

export class TestRpcs extends RpcGroup.make(
  /** Opens a chat right away. In the real app a mutual like does this. */
  Rpc.make("StartTestChat", { payload: { with: UserId }, success: ChatSummary }),
).middleware(Authentication) {}

/** Everything the development server answers: the real calls and the test ones. */
export class DevRpcs extends TactRpcs.merge(TestRpcs) {}
