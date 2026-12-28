import { PhoneNumber } from "@tact/api"
import { Config, Redacted, Schema } from "effect"
import type { ReviewerLogin } from "./accounts/Auth.ts"
import { SCORE_SINCE_CONSENT } from "./feed/score.ts"
import { GoogleKey } from "./notifications/PushService.ts"

const list = (text: string) =>
  text
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "")

/** Ids of our apps, separated by commas. They are public. Without any, that way in is off. */
const clientIds = (name: string) =>
  Config.String(name).pipe(Config.withDefault(""), Config.map(list))

/**
 * "+4810", seven digits, a colon and six digits. No phone can have a number that starts
 * like this. The public test numbers are left out. Empty means that it is off.
 */
const ReviewerText = Schema.String.check(
  Schema.isPattern(/^(\+4810(?!000000)\d{7}:\d{6})?$/, {
    message: "TACT_REVIEWER_LOGIN has to look like +4810 and seven digits, a colon and six digits",
  }),
)

const readReviewer = (text: Redacted.Redacted<string>): ReviewerLogin | undefined => {
  const [phone, code] = Redacted.value(text).split(":")
  if (!phone || !code) return undefined
  return { phone: PhoneNumber.make(phone), code: Redacted.make(code) }
}

/** What the released server reads when it is deployed. The README explains each one. */
export const releaseConfig = Config.all({
  /** Signs sessions and scrambles phone numbers. Changing it signs everyone out. */
  secret: Config.Redacted("TACT_AUTH_SECRET"),
  google: clientIds("TACT_GOOGLE_CLIENT_ID"),
  apple: clientIds("TACT_APPLE_CLIENT_IDS"),
  /** Their codes are easy to guess, so this must stay off where real people are. */
  testNumbers: Config.Boolean("TACT_TEST_NUMBERS").pipe(Config.withDefault(false)),
  /** The way in for store reviewers. Neither the number nor the code may be public. */
  reviewer: Config.schema(Schema.Redacted(ReviewerText), "TACT_REVIEWER_LOGIN").pipe(
    Config.withDefault(Redacted.make("")),
    Config.map(readReviewer),
  ),
  /** It looks at nothing, so this must stay off where real people are. */
  photoCheckStandIn: Config.Boolean("TACT_PHOTO_CHECK_STAND_IN").pipe(Config.withDefault(false)),
  /** Cloudflare's AI looks at photos and videos. With the stand-in, moderators switch it on. */
  photoCheckAi: Config.Boolean("TACT_PHOTO_CHECK_AI").pipe(Config.withDefault(false)),
  /** "name:email" of each moderator, with commas. Without any, their page lets nobody in. */
  moderators: Config.Redacted("TACT_MODERATORS").pipe(Config.withDefault(Redacted.make(""))),
  /** Cloudflare Access stands in front of their page. Without both, it lets nobody in. */
  accessTeam: Config.String("TACT_ACCESS_TEAM").pipe(Config.withDefault("")),
  accessAudience: Config.String("TACT_ACCESS_AUD").pipe(Config.withDefault("")),
  /** It gives diamonds away, so this must stay off where real people are. */
  purchaseStandIn: Config.Boolean("TACT_PURCHASE_STAND_IN").pipe(Config.withDefault(false)),
  /** The app's bundle id. With it, diamonds are sold through Apple, and the stand-in is off. */
  appStoreApp: Config.String("TACT_APPSTORE_BUNDLE_ID").pipe(Config.withDefault("")),
  /** Whose App Attest counts, see "App Attest" in the README. Without any, nobody looks at it. */
  ourApps: clientIds("TACT_APP_ATTEST_APPS"),
  /** Refuses face checks without Apple's proof, so Android phones too. */
  proofNeeded: Config.Boolean("TACT_APP_PROOF_NEEDED").pipe(Config.withDefault(false)),
  /**
   * Lets people compare their photos with their face on their phone. It needs the texts in the
   * policy first, see "Comparing photos with the face" in the README.
   */
  comparesPhotos: Config.Boolean("TACT_COMPARE_PHOTOS").pipe(Config.withDefault(false)),
  smsapiToken: Config.option(Config.Redacted("TACT_SMSAPI_TOKEN")),
  smsapiSender: Config.option(Config.String("TACT_SMSAPI_SENDER")),
})

/** What both the chats and the server read. Without any, ended chats leave no copy. */
export const copyKeysConfig = Config.Redacted("TACT_CHAT_COPY_KEYS").pipe(
  Config.withDefault(Redacted.make("")),
)

/**
 * What both read. When it is on, whoever misses a date is asked about it, warned, and then can't
 * write for a while. See "Missed dates" in the README for what has to be done before.
 */
export const missedDatesConfig = Config.Boolean("TACT_MISSED_DATES").pipe(Config.withDefault(false))

/**
 * What both read. When it is on, chats note who answers, and a hidden score changes the order of
 * the feed. "yes" counts only people who agreed to that. "trial" counts everyone, for a test server.
 * See "The hidden score" in the README for what has to be done before.
 */
export const feedScoreConfig = Config.Literals(["no", "yes", "trial"], "TACT_FEED_SCORE").pipe(
  Config.withDefault("no" as const),
  Config.map((value) => ({
    isOn: value !== "no",
    sinceConsent: value === "trial" ? 1 : SCORE_SINCE_CONSENT,
  })),
)

/** What the chats read to tell phones about messages. Without these, they tell nobody. */
export const pushConfig = Config.all({
  apple: Config.option(
    Config.all({
      key: Config.Redacted("TACT_APNS_KEY"),
      keyId: Config.String("TACT_APNS_KEY_ID"),
      teamId: Config.String("TACT_APNS_TEAM_ID"),
      topic: Config.String("TACT_APNS_TOPIC"),
    }),
  ),
  google: Config.option(
    Config.schema(Schema.Redacted(Schema.fromJsonString(GoogleKey)), "TACT_FIREBASE_KEY").pipe(
      Config.map(Redacted.value),
    ),
  ),
})
