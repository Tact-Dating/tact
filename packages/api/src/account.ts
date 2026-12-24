import { Duration, Schema } from "effect"
import { UserId } from "./ids.ts"
import { nameProblem } from "./name.ts"
import { PhoneCode, PhoneNumber } from "./phone.ts"

export const Provider = Schema.Literals(["google", "apple"])
export type Provider = typeof Provider.Type

export const LoginKind = Schema.Literals(["google", "apple", "phone"])
export type LoginKind = typeof LoginKind.Type

/**
 * What Google or Apple handed to the phone. `nonce` is a secret the phone made
 * for this one try. The token holds only its hash, so a stolen token is useless.
 */
export const ProviderProof = Schema.TaggedStruct("Provider", {
  provider: Provider,
  idToken: Schema.String.check(Schema.isMaxLength(8192)),
  nonce: Schema.String.check(Schema.isMinLength(32), Schema.isMaxLength(128)),
})
export type ProviderProof = typeof ProviderProof.Type

/** Shows that a login belongs to the person who is holding the phone. */
export const LoginProof = Schema.Union([
  Schema.TaggedStruct("Phone", { phone: PhoneNumber, code: PhoneCode }),
  ProviderProof,
])
export type LoginProof = typeof LoginProof.Type

/** The same for a login the account already has, so the number isn't sent again. */
export const OwnProof = Schema.Union([
  Schema.TaggedStruct("OwnPhone", { code: PhoneCode }),
  ProviderProof,
])
export type OwnProof = typeof OwnProof.Type

export const Login = Schema.Struct({
  kind: LoginKind,
  /** Partly hidden, like "+48 ••• ••• 123". */
  label: Schema.String,
})
export type Login = typeof Login.Type

export const Sex = Schema.Literals(["woman", "man", "non-binary"])
export type Sex = typeof Sex.Type

export const ProfileName = Schema.String.check(
  Schema.makeFilter((name: string) => nameProblem(name) === null || "Name not allowed"),
)

/**
 * The privacy policy uses these exact words. A change needs a new version, and
 * everyone has to be asked again.
 */
export const MATCHING_CONSENT = {
  version: 1,
  text: "I agree that Tact uses my sex, who I want to meet, and anything sensitive I choose to share in my profile and chats. Tact uses it to match me with people, show them my profile, deliver my messages and keep the app safe. It can reveal my sexual orientation or sex life. I can withdraw this consent in Settings at any time.",
} as const

/** The version of the terms and the privacy policy that people accept. */
export const TERMS_VERSION = 1

export const Matching = Schema.Struct({
  sex: Sex,
  wantsToMeet: Schema.Array(Sex).check(
    Schema.isMinLength(1),
    Schema.makeFilter((all: ReadonlyArray<Sex>) => new Set(all).size === all.length || "Repeated"),
  ),
  consent: Schema.Literal(MATCHING_CONSENT.version),
})
export type Matching = typeof Matching.Type

/** What is still missing before someone can use Tact, in the order it is asked. */
export const SignUpStep = Schema.Literals(["birthDate", "name", "matching"])
export type SignUpStep = typeof SignUpStep.Type

/**
 * After withdrawing, the answers about sex and who to meet stay this long, so
 * that people can change their mind. The privacy policy says so.
 */
export const WITHDRAWN_ANSWERS_STAY = Duration.days(30)

/** When someone last agreed to MATCHING_CONSENT, and took it back. */
export const ConsentTimes = Schema.Struct({
  givenAt: Schema.Int,
  withdrawnAt: Schema.NullOr(Schema.Int),
})

export const Me = Schema.Struct({
  id: UserId,
  name: Schema.NullOr(Schema.String),
  next: Schema.NullOr(SignUpStep),
  /** Null before the first answer. */
  consent: Schema.NullOr(ConsentTimes),
})
export type Me = typeof Me.Type

/** They can only use the settings until they agree again. */
export const hasWithdrawn = ({ consent }: Pick<Me, "consent">) =>
  consent !== null && consent.withdrawnAt !== null

export const SignedIn = Schema.Struct({ token: Schema.String, me: Me })
export type SignedIn = typeof SignedIn.Type

export class AccountError extends Schema.TaggedError<AccountError>()("AccountError", {
  reason: Schema.Literals([
    /** The code is not the one we sent. */
    "wrongCode",
    /** The code is too old, was used, or was tried too often. */
    "codeExpired",
    /** Too many codes requested. `retryAfter` says how long to wait. */
    "tooManyCodes",
    /** Google or Apple did not confirm this login. */
    "notVerified",
    /** This way to sign in is not set up or not working right now. */
    "unavailable",
    /** The login was disconnected from an account. `retryAfter` says for how long it rests. */
    "resting",
    /** Another account uses this login. */
    "taken",
    /** This email already has an account that opens in another way. */
    "otherWay",
    /** A change to the logins needs a fresh confirmation first. */
    "confirmFirst",
    /** The only way to sign in can't be disconnected. */
    "lastWay",
    /** Under 18. Nothing about this person is kept. */
    "tooYoung",
  ]),
  /** In milliseconds from now, because a phone's clock can be wrong. */
  retryAfter: Schema.NullOr(Schema.Int),
}) {}

export type AccountProblem = AccountError["reason"]
