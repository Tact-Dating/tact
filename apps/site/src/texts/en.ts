/** The shape of every language. The other files must have the same keys. */
export type Texts = Readonly<{
  /** The language's own name, for the list at the top. */
  language: string
  /** For screen readers, before that list. */
  languages: string
  /** For search engines and shared links. */
  description: string

  /** The heading, in two lines. */
  title: string
  title2: string
  lead: string
  soon: string

  steps: string
  like: string
  likeText: string
  agree: string
  agreeText: string
  decide: string
  decideText: string

  /** What the drawn phones say. Where the app has the same words, they come from there. */
  phone: Readonly<{
    prompt: string
    longTerm: string
    away: string
    match: string
    together: string
    aDay: string
    hello: string
    browse: string
    openUntil: string
    reply: string
    itsADate: string
    idea: string
    when: string
    where: string
    stillOn: string
    friend: string
    message: string
    again: string
    same: string
    yes: string
    yesText: string
    no: string
    noText: string
    didNot: string
    didNotText: string
    feltWrong: string
  }>

  face: string
  faceText: string
  faceLimits: string

  out: string
  goodbye: string
  goodbyeText: string
  day: string
  dayText: string
  block: string
  blockText: string

  who: string
  whoText: string
  adults: string
  /** Links to two pages that exist in Polish and English only. */
  privacy: string
  deleteAccount: string

  /** The page behind an invitation. */
  invited: string
  invitedText: string
  yourCode: string
  iphone: string
  android: string
  copies: string
  /** Instead of the two buttons, as long as the app is in no store. */
  copy: string
  copied: string
  /** The button for people who have the app, and what it does. */
  open: string
  opens: string
  /** Under "Coming to iPhone and Android", because a code ends after 30 days. */
  askAgain: string
}>

export const en: Texts = {
  language: "English",
  languages: "Language",
  description:
    "A dating app where a chat is meant to become a date. Coming to iPhone and Android, first in Warsaw.",

  title: "Less ghosting.",
  title2: "More getting to know.",
  lead: "Say what you want, meet, and decide together what comes next.",
  soon: "Coming to iPhone and Android",

  steps: "How a chat becomes a date",
  like: "You like each other",
  likeText: "You see what you have in common, and you have a day to say hello.",
  agree: "You agree on a day",
  agreeText: "A day, an idea and a public place. The chat stays open until after your date.",
  decide: "You decide together",
  decideText:
    "Tact asks you both if you would like to meet again. A yes shows only if you both say it.",

  phone: {
    prompt: "Teach me one thing you know too much about.",
    longTerm: "Here for long term",
    away: "31, 2 km away",
    match: "You and Emma like each other",
    together: "You are both here for long term, and you both like good talks.",
    aDay: "You have a day to say hello. Agree on a date, or both keep the chat, and it stays.",
    hello: "Say hello",
    browse: "Keep browsing",
    openUntil: "Open until after your date",
    reply: "Yes. Somewhere we can hear each other.",
    itsADate: "It's a date",
    idea: "Coffee, then the old bridge",
    when: "Saturday, 11:00",
    where: "Café by the old bridge",
    stillOn: "On Saturday morning we ask you both if it's still on.",
    friend: "Tell a friend where you'll be.",
    message: "Message",
    again: "Would you like to see Emma again?",
    same: "Emma gets the same question. A yes shows only if you both say it.",
    yes: "Yes, I would",
    yesText: "Your chat stays open.",
    no: "Not for me",
    noText: "You choose a kind goodbye.",
    didNot: "It didn't happen",
    didNotText: "Pick another day, or tell us why.",
    feltWrong: "Something felt wrong? Block or report",
  },

  face: "Everyone you talk to has done a face check",
  faceText:
    "Before anyone can like, chat or be seen, they show their face to the camera, live. Tact asks for a few moves, such as looking up or blinking, and changes them each time. The scan stays on their phone.",
  faceLimits:
    "No check catches every fake. If someone doesn't seem real, report them and a person looks at it.",

  out: "An ending is an answer too",
  goodbye: "Say goodbye first",
  goodbyeText: "One short line, so they know where they stand.",
  day: "A day to say hello",
  dayText:
    "Then the chat disappears for you both, unless you agree on a date or both keep it. We keep a locked copy for 90 days, for reports.",
  block: "Block without a word",
  blockText:
    "If something feels wrong, you owe nobody a goodbye. Block or report them, and they are not told why.",

  who: "Who would you like to get to know?",
  whoText: "Tact isn't in the App Store or on Google Play yet. When it is, Warsaw goes first.",
  adults: "Tact is for adults, 18 and over.",
  privacy: "Privacy policy",
  deleteAccount: "Delete your account",

  invited: "You're invited to Tact",
  invitedText:
    "A dating app for adults where people agree to meet. Someone who uses it sent you this link.",
  yourCode: "Your code",
  iphone: "For iPhone",
  android: "For Android",
  copies: "The button copies the code. The app asks for it once.",
  copy: "Copy the code",
  copied: "Copied",
  open: "Open in Tact",
  opens: "If you have the app already, it opens with this code.",
  askAgain: "It isn't in the stores yet. Once it is, ask whoever sent you this link for a new one.",
}
