/**
 * Calls for local development. Only the development server and the development
 * build of the app import this file.
 */
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Provider } from "./account.ts"
import { Authentication } from "./auth.ts"
import { ChatSummary, Person } from "./chat.ts"
import { UserId } from "./ids.ts"
import { TactRpcs } from "./rpcs.ts"

class TestTextRpcs extends RpcGroup.make(
  /**
   * Reads the last text to a number, found by its last three digits. The app
   * knows no more of a connected number. No real text is ever sent in development.
   */
  Rpc.make("ReadTestText", {
    payload: { ending: Schema.String },
    success: Schema.NullOr(Schema.String),
  }),
) {}

class TestChatRpcs extends RpcGroup.make(
  /** Everyone else who finished sign-up on this computer. */
  Rpc.make("ListTestPeople", { success: Schema.Array(Person) }),
  /** Opens a chat right away. In the real app a mutual like does this. */
  Rpc.make("StartTestChat", { payload: { with: UserId }, success: ChatSummary }),
).middleware(Authentication) {}

export class TestRpcs extends TestTextRpcs.merge(TestChatRpcs) {}

/** Everything the development server answers: the real calls and the test ones. */
export class DevRpcs extends TactRpcs.merge(TestRpcs) {}

/** The development server's page that stands in for Google and Apple. */
export const TEST_PROVIDER_PATH = "/test-provider"

/** What the stand-in puts into its token. It is not signed, so only development accepts it. */
export const TestIdToken = Schema.Struct({
  iss: Schema.Literal("tact-test-provider"),
  provider: Provider,
  sub: Schema.String,
  email: Schema.String,
  email_verified: Schema.Boolean,
  nonce: Schema.String,
})
