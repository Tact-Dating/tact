/**
 * Calls for local development. Only the development server and the development
 * build of the app import this file.
 */
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Me, Provider } from "./account.ts"
import { AccountAuthentication, Authentication, CheckedAuthentication } from "./auth.ts"
import { Badge } from "./badges.ts"
import { ChatSummary, Person } from "./chat.ts"
import { UserId } from "./ids.ts"
import { PhotoId, PhotoState } from "./photo.ts"
import { MyProfile } from "./profile.ts"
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
  /** Everyone else on this computer whom people may see. */
  Rpc.make("ListTestPeople", { success: Schema.Array(Person) }).middleware(Authentication),
  /** Opens a chat right away. In the real app a mutual like does this. */
  Rpc.make("StartTestChat", { payload: { with: UserId }, success: ChatSummary }).middleware(
    CheckedAuthentication,
  ),
) {}

class TestFaceCheckRpcs extends RpcGroup.make(
  /** Asks for a new face check. In the real app a moderator does this. */
  Rpc.make("AskMeForFaceCheck", { success: Me }),
).middleware(AccountAuthentication) {}

class TestPhotoRpcs extends RpcGroup.make(
  /** Decides about an own photo. In the real app the check or a moderator does this. */
  Rpc.make("DecideMyPhoto", {
    payload: { id: PhotoId, state: PhotoState },
    success: MyProfile,
  }),
).middleware(Authentication) {}

class TestBadgeRpcs extends RpcGroup.make(
  /** Gives the person who asks badges. In the real app three dates pick each. */
  Rpc.make("EarnBadges", { payload: { badges: Schema.Array(Badge) } }),
).middleware(Authentication) {}

export class TestRpcs extends TestTextRpcs.merge(TestChatRpcs)
  .merge(TestFaceCheckRpcs)
  .merge(TestPhotoRpcs)
  .merge(TestBadgeRpcs) {}

/** Everything the development server answers: the real calls and the test ones. */
export class DevRpcs extends TactRpcs.merge(TestRpcs) {}

/** The development server's page that stands in for Google and Apple. */
export const TEST_PROVIDER_PATH = "/test-provider"

/** Opens the moderators' page on this computer. */
export const TEST_MODERATOR_KEY = "the-key-of-the-test-moderator-on-this-computer"

/** What the stand-in puts into its token. It is not signed, so only development accepts it. */
export const TestIdToken = Schema.Struct({
  iss: Schema.Literal("tact-test-provider"),
  provider: Provider,
  sub: Schema.String,
  email: Schema.String,
  email_verified: Schema.Boolean,
  nonce: Schema.String,
})
