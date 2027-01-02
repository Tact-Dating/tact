import { Effect, Schema, Struct } from "effect"
import { Sex, WantsToMeet } from "./account.ts"
import { Badge } from "./badges.ts"
import { hidesContact } from "./contact.ts"
import { insults } from "./insults.ts"
import { onlyKnown } from "./known.ts"
import { Photo } from "./photo.ts"
import { PhotoMatches } from "./photoMatches.ts"
import { Sign } from "./sign.ts"
import { Video } from "./video.ts"
import type { WordLists } from "./wordLists.ts"

/** The color behind someone's line and the last page of their profile. */
export const Look = Schema.Literals(["burgundy", "plum", "night", "forest", "amber", "smoke"])
export type Look = typeof Look.Type

export const HereFor = Schema.Literals([
  "date",
  "longTerm",
  "casual",
  "friends",
  "talking",
  "letsSee",
])
export type HereFor = typeof HereFor.Type

/** What can attract someone, in the two groups in which people pick. There is no limit. */
export const DAY_TASTES = [
  "conversation",
  "humor",
  "curiosity",
  "music",
  "voice",
  "dancing",
  "cooking",
  "adventures",
  "animals",
  "movies",
  "cuddles",
] as const
export const NIGHT_TASTES = [
  "singing",
  "hands",
  "neighbors",
  "breakfast",
  "kisses",
  "teasing",
  "leading",
  "following",
  "nightSwims",
  "massages",
  "losingAtCards",
  "blindfolds",
  "whispering",
  "knots",
  "upLate",
] as const
export const Taste = Schema.Literals([...DAY_TASTES, ...NIGHT_TASTES])
export type Taste = typeof Taste.Type

export const Drinking = Schema.Literals(["never", "sometimes", "often"])
export type Drinking = typeof Drinking.Type

/**
 * Languages people can say they speak, not the ones of the app. The first six are
 * offered at once. The rest are in the order of their own names.
 */
export const SpokenLanguage = Schema.Literals([
  ...["pl", "en", "uk", "ru", "de", "es"],
  ...["be", "cs", "da", "et", "el", "fr", "hr", "it", "lv", "lt", "hu", "nl", "no", "pt"],
  ...["ro", "sk", "sl", "fi", "sv", "vi", "tr", "bg", "ka", "he", "ar", "hi", "zh", "ja", "ko"],
] as const)
export type SpokenLanguage = typeof SpokenLanguage.Type

export const COMMON_LANGUAGES = 6
export const MAX_LANGUAGES = 8

export const HEIGHT = { min: 140, max: 210 } as const

export const MAX_LINE_LENGTH = 120

export type LineProblem = "length" | "contact" | "insult"

const fits = (line: string) =>
  line === line.trim() &&
  [...line].length <= MAX_LINE_LENGTH &&
  // The box grows with the text, but a column of single letters would fill the screen.
  line.split("\n").length <= 5

/** What keeps someone's line off their profile. An empty one is fine. */
export const lineProblem = (line: string, lists?: WordLists): LineProblem | null => {
  if (!fits(line)) return "length"
  if (hidesContact(line, lists)) return "contact"
  return insults(line) ? "insult" : null
}

/** The rules about words can grow, and lines from before must still be readable. */
export const Line = Schema.String.check(
  Schema.makeFilter((line: string) => fits(line) || "Line not allowed"),
)
const NewLine = Schema.String.check(
  Schema.makeFilter((line: string) => lineProblem(line) === null || "Line not allowed"),
)

/** Each only once. */
const several = <S extends Schema.Schema<string>>(each: S, max: number) =>
  Schema.Array(each).check(
    Schema.isMaxLength(max),
    Schema.makeFilter(
      (all: ReadonlyArray<string>) => new Set(all).size === all.length || "Repeated",
    ),
  )

/** What people say about themselves, besides photos. Null means not answered. */
export const ProfileDetails = Schema.Struct({
  sex: Sex,
  wantsToMeet: WantsToMeet,
  look: Look,
  line: Line,
  tastes: onlyKnown(Taste),
  hereFor: Schema.NullOr(HereFor),
  languages: several(SpokenLanguage, MAX_LANGUAGES),
  drinking: Schema.NullOr(Drinking),
  /** In centimeters. */
  height: Schema.NullOr(
    Schema.Int.check(Schema.isBetween({ minimum: HEIGHT.min, maximum: HEIGHT.max })),
  ),
  /** The sign narrows down the birthday, so people see it only when this is on. */
  showsSign: Schema.Boolean,
  /** Others don't see these, whoever picked them. */
  hiddenBadges: several(Badge, Badge.literals.length),
})
export type ProfileDetails = typeof ProfileDetails.Type

/** Only what someone changed. */
export const ProfileChange = Schema.Struct({
  ...ProfileDetails.fields,
  line: NewLine,
  tastes: several(Taste, Taste.literals.length),
}).mapFields(Struct.map(Schema.optionalKey))
export type ProfileChange = typeof ProfileChange.Type

/** Something that others need to see is still missing. */
export class ProfileUnfinished extends Schema.TaggedError<ProfileUnfinished>()(
  "ProfileUnfinished",
  { missing: Schema.Literals(["photo", "hereFor"]) },
) {}

/** The own profile, also with what others don't see. */
export const MyProfile = Schema.Struct({
  details: ProfileDetails,
  /** In the order they are shown. The first is the main one. */
  photos: Schema.Array(Photo),
  video: Schema.NullOr(Video),
  age: Schema.Int,
  sign: Sign,
  /** All that they have, also the hidden ones. */
  badges: onlyKnown(Badge),
  /** Null only from a server that is older than comparing photos with the face check. */
  matches: Schema.NullOr(PhotoMatches).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
})
export type MyProfile = typeof MyProfile.Type
