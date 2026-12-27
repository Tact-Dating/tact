import {
  type Badge,
  type DatePlan,
  type GoodbyeLine,
  type ProfileDetails,
  type SeenBy,
  squareOf,
  UserId,
} from "@tact/api"
import type { demoPhotos, demoVoices } from "./demoChatFiles.ts"
import type { demoPictures } from "./demoPictures.ts"

export interface DemoPerson extends Omit<ProfileDetails, "wantsToMeet"> {
  readonly name: string
  readonly born: string
  readonly picture: keyof typeof demoPictures
  readonly seenBy: SeenBy
  readonly online: boolean
  /** Shown on the profile, as if enough people had picked them after a date. */
  readonly badges: ReadonlyArray<Badge>
  /** In or near Warsaw. */
  readonly place: readonly [latitude: number, longitude: number] | null
}

const base = {
  tastes: ["conversation", "humor"],
  hereFor: "date",
  languages: ["pl", "en"],
  drinking: "sometimes",
  height: 172,
  showsSign: false,
  seenBy: "everyone",
  online: false,
  badges: [],
  hiddenBadges: [],
} as const

/** The account that the reviewers sign in to, as they find it. */
export const REVIEWER: DemoPerson = {
  ...base,
  name: "Sam",
  born: "1994-05-14",
  sex: "woman",
  picture: "sam",
  look: "burgundy",
  line: "This is the demo account. Change anything you like.",
  hereFor: "longTerm",
  languages: ["en"],
  badges: ["listener", "onTime"],
  place: null,
}

/**
 * Their names say what they are, because the reviewers must not take them for real
 * people. The ids are fixed, so preparing them again changes them instead of adding more.
 */
const demoPerson = (n: number, person: Omit<DemoPerson, keyof typeof base> & Partial<DemoPerson>) =>
  ({
    ...base,
    ...person,
    id: UserId.make(`eu_user_de300000-0000-4000-8000-${String(n).padStart(12, "0")}`),
  }) satisfies DemoPerson & { readonly id: UserId }

const kinga = demoPerson(1, {
  name: "Demo Kinga",
  born: "1996-03-08",
  sex: "woman",
  picture: "kinga",
  look: "forest",
  line: "I know every café on this side of the river.",
  online: true,
  place: [52.24, 21.05],
})
const tomek = demoPerson(2, {
  name: "Demo Tomek",
  born: "1991-11-20",
  sex: "man",
  picture: "tomek",
  look: "amber",
  line: "Mountains on weekends, pancakes on Mondays.",
  height: 186,
  place: [52.2, 20.98],
})
const lena = demoPerson(3, {
  name: "Demo Lena",
  born: "1993-07-02",
  sex: "woman",
  picture: "lena",
  look: "night",
  line: "Looking for someone to be wrong about films with.",
  hereFor: "longTerm",
  online: true,
  place: [52.23, 21.0],
})
const adam = demoPerson(4, {
  name: "Demo Adam",
  born: "1989-01-27",
  sex: "man",
  picture: "adam",
  look: "smoke",
  line: "Will lend you a book and ask about it later.",
  hereFor: "longTerm",
  height: 179,
  place: [52.26, 20.95],
})
const iga = demoPerson(5, {
  name: "Demo Iga",
  born: "1998-09-16",
  sex: "woman",
  picture: "iga",
  look: "plum",
  line: "My plants have names. I will introduce you.",
  place: [52.19, 21.03],
})
const hania = demoPerson(12, {
  name: "Demo Hania",
  born: "1994-02-19",
  sex: "woman",
  picture: "hania",
  look: "smoke",
  line: "I read the last page first. Judge me.",
  place: [52.21, 20.99],
})

/** They like the demo account, so a heart for them is a match at once. */
export const LIKING = [
  demoPerson(6, {
    name: "Demo Ola",
    born: "1995-04-02",
    sex: "woman",
    picture: "ola",
    look: "burgundy",
    line: "Better in person, promise. I come with a very old dog.",
    tastes: ["conversation", "humor", "dancing", "breakfast"],
    hereFor: "longTerm",
    showsSign: true,
    online: true,
    badges: ["funny", "kind", "likePhotos"],
    place: [52.225, 21.01],
  }),
  demoPerson(7, {
    name: "Demo Marek",
    born: "1990-10-11",
    sex: "man",
    picture: "marek",
    look: "forest",
    line: "I will beat you at Scrabble and be annoying about it.",
    tastes: ["humor", "curiosity"],
    badges: ["smart", "stories"],
    height: 183,
    place: [52.27, 20.98],
  }),
  demoPerson(8, {
    name: "Demo Zosia",
    born: "1997-07-19",
    sex: "woman",
    picture: "zosia",
    look: "plum",
    line: "Learning salsa. It is going badly, come along?",
    tastes: ["dancing", "music", "voice"],
    place: [52.24, 21.08],
  }),
  demoPerson(9, {
    name: "Demo Kuba",
    born: "1992-01-30",
    sex: "man",
    picture: "kuba",
    look: "amber",
    line: "I make a playlist for everything, also for laundry.",
    tastes: ["music", "singing", "curiosity"],
    hereFor: "letsSee",
    online: true,
    place: [52.17, 21.04],
  }),
]

/** Joined with the link of the demo account, says hello, and waits in the chats. */
export const JOINED = demoPerson(11, {
  name: "Demo Jan",
  born: "1968-06-21",
  sex: "man",
  picture: "jan",
  look: "smoke",
  line: "Retired sailor, not retired from dancing.",
  tastes: ["dancing", "conversation"],
  place: [52.21, 21.11],
})

/** A heart for one of them stays without an answer, as it often does. */
const OTHERS = [
  demoPerson(10, {
    name: "Demo Nina",
    born: "1994-12-05",
    sex: "non-binary",
    picture: "nina",
    look: "night",
    line: "Ask me about the longest walk I ever took.",
    hereFor: "friends",
    // The app says that the photos come after a match.
    seenBy: "withoutPhotos",
    place: [52.4, 20.93],
  }),
]

/** A text, a photo or a voice message. */
type Said =
  string | { readonly photo: keyof typeof demoPhotos } | { readonly voice: keyof typeof demoVoices }

/** One chat for each state that a chat can be in. */
export interface DemoChat {
  readonly with: DemoPerson & { readonly id: UserId }
  /** From the first to the last. */
  readonly says: ReadonlyArray<readonly ["them" | "me", Said]>
  /** Whether the demo account has seen all of it. */
  readonly read: boolean
  readonly keptBy: ReadonlyArray<"them" | "me">
  readonly goodbye?: GoodbyeLine
  /** The other person spent a diamond on this, and waits for an answer. */
  readonly note?: string
  /** The other person asks for this date. */
  readonly asksOut?: Omit<DatePlan, "startsAt" | "times"> & { readonly inDays: number }
  /** In hours, when it is not the usual day. */
  readonly endsIn?: number
}

export const DEMO_CHATS: ReadonlyArray<DemoChat> = [
  {
    // Over, with the other person's last line.
    with: iga,
    says: [],
    read: false,
    keptBy: [],
    goodbye: "metSomeone",
  },
  {
    // Both keep it, so it has no end. The demo account is asked for a date.
    with: adam,
    says: [
      ["them", "I finished the book you told me about. we need to talk about that ending"],
      ["me", "told you! coffee first, spoilers second"],
      ["them", { photo: "coffee" }],
      ["them", "deal. same place as last time?"],
      ["me", "same place. when are you free?"],
    ],
    read: true,
    keptBy: ["them", "me"],
    asksOut: { inDays: 3, idea: "coffee", place: "Same place as last time" },
  },
  {
    // The other person wants to keep it. The demo account can agree.
    with: lena,
    says: [
      ["me", "okay, worst film you secretly love?"],
      ["them", "anything with a talking dog. no regrets"],
      ["them", { voice: "talkingDog" }],
      ["me", "that is a brave thing to admit"],
    ],
    read: true,
    keptBy: ["them"],
  },
  {
    // Ends in less than three hours, and it is the demo account's turn.
    with: tomek,
    says: [
      ["them", "so, pancakes: sweet or savory?"],
      ["me", "sweet, always"],
      ["them", "correct answer. are you free on Saturday?"],
    ],
    read: true,
    keptBy: [],
    endsIn: 2.7,
  },
  {
    // New, with something to read.
    with: kinga,
    says: [
      ["them", "hi! I am a demo person, so I never answer"],
      ["them", "but you can write to me, keep this chat or say goodbye"],
    ],
    read: false,
    keptBy: [],
  },
  {
    // Opened with a diamond. The other person can't write more before an answer.
    with: hania,
    note: "you say you are the demo account. I spent a diamond to ask what that is like",
    says: [],
    read: false,
    keptBy: [],
  },
]

export const DEMO_PEOPLE = [kinga, tomek, lena, adam, iga, hania, ...LIKING, JOINED, ...OTHERS]

export const squareFor = ({ place }: DemoPerson) => (place === null ? null : squareOf(...place))
