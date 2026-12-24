import { Config, Redacted } from "effect"

const list = (text: string) =>
  text
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "")

/** Ids of our apps, separated by commas. They are public. Without any, that way in is off. */
const clientIds = (name: string) =>
  Config.String(name).pipe(Config.withDefault(""), Config.map(list))

/** What the released server reads when it is deployed. The README explains each one. */
export const releaseConfig = Config.all({
  /** Signs sessions and scrambles phone numbers. Changing it signs everyone out. */
  secret: Config.Redacted("TACT_AUTH_SECRET"),
  google: clientIds("TACT_GOOGLE_CLIENT_ID"),
  apple: clientIds("TACT_APPLE_CLIENT_IDS"),
  /** Their codes are easy to guess, so this must stay off where real people are. */
  testNumbers: Config.Boolean("TACT_TEST_NUMBERS").pipe(Config.withDefault(false)),
  /** It looks at nothing, so this must stay off where real people are. */
  photoCheckStandIn: Config.Boolean("TACT_PHOTO_CHECK_STAND_IN").pipe(Config.withDefault(false)),
  /** "name:key" of each moderator, with commas. Without any, their page lets nobody in. */
  moderatorKeys: Config.Redacted("TACT_MODERATOR_KEYS").pipe(Config.withDefault(Redacted.make(""))),
  smsapiToken: Config.option(Config.Redacted("TACT_SMSAPI_TOKEN")),
  smsapiSender: Config.option(Config.String("TACT_SMSAPI_SENDER")),
})
