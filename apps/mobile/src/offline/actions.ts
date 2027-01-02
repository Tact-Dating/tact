import {
  Captions,
  ChatId,
  type FeedPerson,
  GoodbyeLine,
  type MyProfile,
  Notify,
  type Photo,
  PhotoAppeal,
  PhotoId,
  ProfileChange,
  ProfileName,
  ReportedPage,
  ReportNote,
  ReportReason,
  SeenBy,
  UserId,
  type Video,
} from "@tact/api"
import { Schema } from "effect"

const aboutPhoto = { id: PhotoId }
const aboutPerson = { id: UserId }

/**
 * What nobody has to wait for. It shows at once and is sent behind that, and without internet
 * once it is back. All of it can arrive twice and still count once.
 */
export const Action = Schema.Union([
  Schema.TaggedStruct("SaveProfile", { change: ProfileChange }),
  Schema.TaggedStruct("SetName", { name: ProfileName }),
  Schema.TaggedStruct("RemovePhoto", aboutPhoto),
  Schema.TaggedStruct("MakeMainPhoto", aboutPhoto),
  Schema.TaggedStruct("OrderPhotos", { ids: Schema.Array(PhotoId) }),
  Schema.TaggedStruct("CaptionVideo", { ...aboutPhoto, captions: Captions }),
  Schema.TaggedStruct("AskAboutPhoto", aboutPhoto),
  Schema.TaggedStruct("AppealPhoto", { ...aboutPhoto, note: PhotoAppeal }),
  Schema.TaggedStruct("SetSeenBy", { seenBy: SeenBy }),
  Schema.TaggedStruct("SetNotify", { notify: Notify }),
  Schema.TaggedStruct("Like", aboutPerson),
  Schema.TaggedStruct("DismissInvited", aboutPerson),
  Schema.TaggedStruct("Block", aboutPerson),
  Schema.TaggedStruct("Unblock", aboutPerson),
  Schema.TaggedStruct("Report", {
    ...aboutPerson,
    reason: ReportReason,
    note: ReportNote,
    page: Schema.optionalKey(ReportedPage),
  }),
  Schema.TaggedStruct("Goodbye", {
    chat: ChatId,
    line: GoodbyeLine,
    notSafe: Schema.optionalKey(Schema.Boolean),
    warned: Schema.optionalKey(Schema.Boolean),
  }),
])
export type Action = typeof Action.Type

/** One of them on its way. */
export const Entry = Schema.Struct({
  id: Schema.String,
  action: Action,
  /**
   * When the server had it, or null until then. Some stay for a while after that, because
   * what the app loaded before still doesn't know about them.
   */
  savedAt: Schema.NullOr(Schema.Number),
})
export type Entry = typeof Entry.Type

export const isWaiting = ({ savedAt }: Entry) => savedAt === null

/** Whom this phone shows no more, whatever an older answer of the server still says. */
export const hiddenPeople = (entries: ReadonlyArray<Entry>): ReadonlySet<UserId> =>
  new Set(
    entries.flatMap(({ action }) =>
      action._tag === "Block" || action._tag === "Report" ? [action.id] : [],
    ),
  )

/** The chats that this person has left. */
export const leftChats = (entries: ReadonlyArray<Entry>): ReadonlySet<ChatId> =>
  new Set(entries.flatMap(({ action }) => (action._tag === "Goodbye" ? [action.chat] : [])))

/** After unblocking someone they may show up again. */
export const withEntry = (entries: ReadonlyArray<Entry>, entry: Entry): ReadonlyArray<Entry> => {
  const { action } = entry
  const others =
    action._tag === "Unblock"
      ? entries.filter((each) => isWaiting(each) || !hiddenPeople([each]).has(action.id))
      : entries
  return [...others, entry]
}

const staysAfter = (action: Action) =>
  action._tag === "Block" ||
  action._tag === "Report" ||
  action._tag === "Unblock" ||
  action._tag === "DismissInvited" ||
  action._tag === "Goodbye"

export const withSaved = (entries: ReadonlyArray<Entry>, id: string, now: number) =>
  entries.flatMap((entry) =>
    entry.id !== id ? [entry] : staysAfter(entry.action) ? [{ ...entry, savedAt: now }] : [],
  )

/** Whoever joined with the own link and got an answer waits no more. */
export const invitedChange = (
  action: Action,
): ((people: ReadonlyArray<FeedPerson>) => ReadonlyArray<FeedPerson>) | null => {
  switch (action._tag) {
    case "Like":
    case "DismissInvited":
    case "Block":
    case "Report":
      return (people) => people.filter(({ id }) => id !== action.id)
    default:
      return null
  }
}

/** What an action changes about the own profile, or null when it is about something else. */
export const profileChange = (action: Action): ((profile: MyProfile) => MyProfile) | null => {
  switch (action._tag) {
    case "SaveProfile":
      return (profile) => ({ ...profile, details: { ...profile.details, ...action.change } })
    case "RemovePhoto":
      return ({ photos, video, matches, ...rest }) => ({
        ...rest,
        matches: matches && { ...matches, photos: matches.photos.filter((id) => id !== action.id) },
        photos: photos.filter(({ id }) => id !== action.id),
        video: video?.id === action.id ? null : video,
      })
    case "MakeMainPhoto":
      return inOrder([action.id])
    case "OrderPhotos":
      return inOrder(action.ids)
    case "CaptionVideo":
      return ({ video, ...rest }) => ({
        ...rest,
        video: video?.id === action.id ? { ...video, captions: action.captions } : video,
      })
    case "AskAboutPhoto":
    case "AppealPhoto": {
      const asked = <P extends Photo | Video>(each: P): P =>
        each.id === action.id ? { ...each, state: "asked" } : each
      return ({ photos, video, ...rest }) => ({
        ...rest,
        photos: photos.map(asked),
        video: video && asked(video),
      })
    }
    default:
      return null
  }
}

/** These come first, and the others after them as they were. */
const inOrder =
  (ids: ReadonlyArray<PhotoId>) =>
  (profile: MyProfile): MyProfile => ({
    ...profile,
    photos: [
      ...ids.flatMap((id) => profile.photos.filter((photo) => photo.id === id)),
      ...profile.photos.filter((photo) => !ids.includes(photo.id)),
    ],
  })

/** Hiding takes effect only when the server knows it, and people should know that until then. */
export const hidesMore = (now: SeenBy, before: SeenBy) =>
  SeenBy.literals.indexOf(now) > SeenBy.literals.indexOf(before)
