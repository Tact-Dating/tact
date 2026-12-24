/** The shape of every language. The other files must have the same keys. */
export type Texts = Readonly<{
  /** The language's own name, for the list at the top. */
  language: string
  /** For screen readers, before that list. */
  languages: string
  /** For search engines and shared links. */
  description: string

  title: string
  lead: string
  soon: string

  steps: string
  like: string
  likeText: string
  ask: string
  askText: string
  still: string
  stillText: string

  /** What the drawn phones say. Where the app has the same words, they come from there. */
  phone: Readonly<{
    endsIn24: string
    endsIn19: string
    both: string
    hello: string
    here: string
    which: string
    yesThat: string
    message: string
    asks: string
    idea: string
    when: string
    where: string
    no: string
    yes: string
    today: string
    todayText: string
    coming: string
    notComing: string
  }>

  face: string
  faceText: string
  faceLimits: string
  signIn: string
  moves: Readonly<{ left: string; up: string; blink: string; smile: string; done: string }>

  out: string
  goodbye: string
  goodbyeText: string
  goodbyeLine: string
  day: string
  dayText: string
  block: string
  blockText: string

  warsaw: string
  warsawText: string
  adults: string
}>

export const en: Texts = {
  language: "English",
  languages: "Language",
  description:
    "A dating app where a chat is meant to become a date. Coming to iPhone and Android, first in Warsaw.",

  title: "For people who actually want to meet",
  lead: "Tact is a dating app where a chat is meant to become a date. Agree on one and the chat stays open. If it isn't a match, you say goodbye and they know.",
  soon: "Coming to iPhone and Android",

  steps: "How a chat becomes a date",
  like: "Like each other",
  likeText: "When it's mutual, a chat opens. You have 24 hours to talk.",
  ask: "Ask, or be asked",
  askText: "Pick a day and an idea. They say yes, or not this time.",
  still: "Check it's still on",
  stillText:
    "On the day, Tact asks you both. Afterwards you decide together whether to keep talking.",

  phone: {
    endsIn24: "Disappears in 24 h",
    endsIn19: "Disappears in 19 h",
    both: "You both like good conversation",
    hello: "heyy, so how is the bread hunt going",
    here: "currently here. bread is ok, coffee is great",
    which: "haha is that the one on Ząbkowska?",
    yesThat: "yes! come and try it",
    message: "Message",
    asks: "Ola asks you out",
    idea: "Dog walk, then coffee",
    when: "Saturday, 11:00",
    where: "Park Skaryszewski, main gate",
    no: "Not this time",
    yes: "Yes, let's",
    today: "Still on for this morning?",
    todayText: "Park Skaryszewski, main gate. Ola gets the same question.",
    coming: "I'll be there",
    notComing: "I can't make it",
  },

  face: "Everyone shows their face first",
  faceText:
    "Before anyone can like, chat or be seen, they show their face to the camera, live. Tact asks for a few moves, such as looking up or blinking, and changes them each time. The scan stays on their phone.",
  faceLimits:
    "No check catches every fake. If someone doesn't seem real, report them and a person looks at it.",
  signIn:
    "You sign in with Google, Apple or your phone number, which makes it harder to come back as someone new. No ID needed.",
  moves: {
    left: "Turn your head left",
    up: "Look up",
    blink: "Now blink twice",
    smile: "Give us a smile",
    done: "All done",
  },

  out: "If it doesn't work out",
  goodbye: "Say goodbye first",
  goodbyeText: "Ending a chat sends one short line, so they know where they stand.",
  goodbyeLine: "Nice talking, but not a match for me.",
  day: "Chats end after 24 hours",
  dayText:
    "Photos go with the chat. Agree on a date, or both choose to keep the chat, and it stays.",
  block: "Block without a word",
  blockText:
    "If something feels wrong, you owe nobody a goodbye. Block or report them, and they are not told why.",

  warsaw: "First in Warsaw",
  warsawText: "Tact isn't in the App Store or on Google Play yet. When it is, Warsaw goes first.",
  adults: "Tact is for adults, 18 and over.",
}
