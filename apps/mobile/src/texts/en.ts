import type { LoginKind, Provider } from "@tact/api"
import type { Failure, Move } from "../face/moves.ts"
import { oneOrMore } from "./plural.ts"
import { providerNames } from "./providerNames.ts"

const login = (kind: LoginKind) => (kind === "phone" ? "your phone number" : providerNames[kind])
const Login = (kind: LoginKind) => (kind === "phone" ? "Your phone number" : providerNames[kind])

/**
 * Every text of the app in English, grouped by screen. The other languages must
 * have the same ones, so a missing translation is a type error.
 */
export const en = {
  common: {
    back: "Back",
    continue: "Continue",
    tryAgain: "Try again",
    unreachable: "Can't reach Tact right now.",
  },
  /** Other languages end these with a dot, so never put one at the end of a sentence there. */
  time: {
    minutes: (n: number) => `${n} min`,
    hours: (n: number) => `${n} h`,
    date: (day: number, month: string, year: number) => `${day} ${month} ${year}`,
  },
  problems: {
    unreachable: "Can't reach Tact right now. Try again in a moment.",
    unknown: "Something went wrong. Try again.",
    wrongCode: "That's not the code we sent. Check it and try again.",
    codeExpired: "This code doesn't work anymore. Send a new one.",
    /** `wait` is one of the texts in `time`, here and everywhere else. */
    tooManyCodes: (wait: string) => `Too many codes. You can get a new one in ${wait}.`,
    notVerified: "That login could not be confirmed. Try again.",
    unavailable: "This way to sign in isn't working right now. Try another one.",
    resting: (days: number) =>
      `This login was on another account until recently. It can be used again in ${days} ${oneOrMore(days, "day", "days")}.`,
    taken:
      "This login is on another account. If that account is yours, sign out here and sign in with it.",
    otherWay: "You already have an account with this email. Sign in the way you did before.",
    confirmFirst: "That took too long. Please start again.",
    lastWay: "This is your only way in, so it stays.",
    banned: "This account is banned for breaking our rules.",
    tooYoung: "You need to be 18 to join.",
  },
  welcome: {
    /** On the paper note in the picture, so very short. */
    note: { title: "It's a date", what: "Dessert,", when: "Friday, 7 pm" },
    title: "Less ghosting. More actual dates.",
    text: "Agree on a date and your chat stays open. Not a match? You say goodbye.",
    start: "Get started",
    known: "I already have an account",
  },
  born: {
    title: "When were you born?",
    day: "Day",
    month: "Month",
    year: "Year",
    /** In languages with cases, as in "24 December". */
    months: [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ],
    notChosen: "Not chosen",
    noSuchDate: "That date doesn't exist. Check the day.",
    rule: "People see your age, never the date. You can't change it later.",
    yourAge: (age: number) => `You're ${age}. People see your age, never the date.`,
    /** Asked for every date, so that a wrong turn of a wheel doesn't count. */
    sure: {
      question: (age: number) => `Are you ${age}?`,
      text: (date: string) => `You entered ${date}. You can't change it later.`,
      yes: "Yes, that's right",
      no: "No, change the date",
    },
  },
  young: {
    title: "Tact is for adults",
    text: "You need to be 18 to join, so we can't open an account for you. We don't keep the date you entered.",
  },
  signIn: {
    title: "One person, one account",
    text: "Signing in makes it harder to delete the app and come back as someone new.",
    privacy: "Your email stays hidden. People see your name only in a chat with you.",
    terms: "By continuing you agree to our Terms of service and Privacy policy.",
    with: (provider: Provider) => `Continue with ${providerNames[provider]}`,
    withPhone: "Use my phone number",
  },
  number: {
    title: "What's your number?",
    newTitle: "Your new number",
    text: "We send a code to check it's yours. Nobody in Tact sees your number.",
    label: "Phone number",
    onlyPolish:
      "For now we can only text Polish numbers, the ones that start with +48. Google and Apple work from anywhere.",
    send: "Send code",
  },
  code: {
    title: "Enter the code",
    sentTo: (number: string) => `We sent six digits to ${number}.`,
    label: "Six digit code",
    again: "Send it again",
    sentAgain: "Sent again",
  },
  name: {
    title: "What should we call you?",
    placeholder: "Your name",
    surprise: "Surprise me",
    text: "Your real name or any other. The feed never shows it, only your chats do.",
    length: (min: number, max: number) => `Use ${min} to ${max} characters.`,
    contact: "Leave out numbers, links and other apps. You can share them in a chat.",
    staff: "This name sounds like someone who works at Tact. Pick another one.",
  },
  who: {
    title: "You, and who you like",
    text: "We ask so that you only meet people who would like to meet you too.",
    me: "I am",
    meOptions: { woman: "Woman", man: "Man", "non-binary": "Non-binary" },
    them: "I want to meet",
    themOptions: { woman: "Women", man: "Men", "non-binary": "Non-binary people" },
    shown: "Your profile shows your sex, but not who you want to meet.",
  },
  chats: {
    title: "Chats",
    empty: "Nothing here yet.",
  },
  chat: {
    back: "Back to chats",
    connecting: "Connecting",
    noLimit: "No time limit",
    endsNow: "Disappearing now",
    endsIn: (wait: string) => `Disappears in ${wait}`,
    goneTitle: "This chat is gone",
    goneText: "It was deleted for both of you.",
    keep: "Keep this chat",
    undoKeep: "Asked to keep it. Undo",
    theyKeep: (name: string) => `${name} wants to keep this chat. Keep it`,
    tooMany: (wait: string) => `Too many messages. You can send more in ${wait}.`,
    message: "Message",
    send: "Send",
    paused: "This chat is paused. You can't write right now.",
  },
  settings: {
    title: "Settings",
    signOut: "Sign out",
  },
  face: {
    title: "Quick face check",
    why: "Everyone does this before they can like, chat or be seen. You'll look at the camera and turn your head when we ask.",
    more: "It helps keep fake profiles out. No passport or ID needed.",
    againTitle: "One more face check",
    againWhy:
      "A moderator needs to know that a real person uses this account. Until you pass, nobody sees you and your chats are closed.",
    againMore: "We ask for this when something about an account raises doubts, such as a report.",
    privacy: "The scan stays on your phone. We only learn if you passed.",
    start: "Start face check",
    later: "Later, let me look around",
    fit: { title: "Fit your face in the circle", hint: "Find some light and take off sunglasses." },
    ready: "I'm ready",
    closer: { title: "Move closer", hint: "Fill the dotted oval with your face." },
    ahead: { title: "Look straight ahead", hint: "Hold still for a moment." },
    moves: {
      left: { title: "Turn your head left", hint: "Slowly, then hold." },
      right: { title: "Turn your head right", hint: "Slowly, then hold." },
      up: { title: "Look up", hint: "Only your head, not the phone." },
      down: { title: "Look down", hint: "Only your head, not the phone." },
      smile: { title: "Give us a smile", hint: "Look at the camera and hold it." },
      blink: { title: "Now blink twice", hint: "Then look back at the camera." },
    } satisfies Record<Move, { title: string; hint: string }>,
    wrongWay: "Now the other way.",
    failures: {
      notSeen: {
        title: "We couldn't see you well",
        hint: "It may be too dark. Face a window or a lamp, and keep your whole face in the circle.",
      },
      notAlone: { title: "There's someone with you", hint: "Only your face can be in the circle." },
      noMove: {
        title: "We missed that move",
        hint: "Move your head a little more, and come back to the middle after each move.",
      },
    } satisfies Record<Failure, { title: string; hint: string }>,
    noCamera: {
      title: "Tact can't use your camera",
      hint: "Allow the camera in your phone's settings, then come back.",
    },
    openSettings: "Open settings",
    brokenCamera: {
      title: "The camera didn't start",
      hint: "Close other apps that use it, then try again.",
    },
    saving: "One moment",
    notSaved: {
      title: "You did it",
      hint: "But we couldn't save it. You don't have to repeat the check.",
    },
    done: { title: "All done", hint: "You passed the face check." },
    /** The line in the settings, about the check. */
    setting: "Face check",
    startShort: "Start check",
    notDone: "Not done yet. Nobody sees you until you pass.",
    neededAgain: "We need a new one. Nobody sees you until you pass.",
    passed: (date: string) => `Passed on ${date}`,
    passedToday: "Passed today",
    /** Instead of a chat, while there is no passed check. */
    closed: { title: "This chat is closed for now", hint: "Pass the face check to open it again." },
  },
  consent: {
    title: "Your consent",
    isGiven: "Matching you with people",
    isWithdrawn: "Withdrawn. Your profile is hidden.",
    /** `day` is one of the dates in `time`. */
    given: (day: string) =>
      `You agreed on ${day}. If you withdraw it, your profile is hidden, and your feed and chats stop at once.`,
    withdraw: "Withdraw my consent",
    withdrawnTitle: "You withdrew it",
    withdrawn: (day: string) =>
      `Your profile is hidden, and your feed and chats have stopped. If you don't agree again by ${day}, we delete your answers about your sex and who you want to meet.`,
    answersDeleted:
      "Your profile is hidden, and your feed and chats have stopped. We deleted your answers about your sex and who you want to meet, so we'll ask you again.",
    agree: "I agree again",
    answer: "Answer again",
  },
  /** Shown instead of the feed and chats after withdrawing the consent. */
  hidden: {
    title: "Your profile is hidden",
    text: "You withdrew your consent to matching. Your feed and chats stop until you agree again.",
    action: "See what I agreed to",
  },
  deleting: {
    title: "Delete my account",
    short: "Your profile and chats go for good.",
    question: "Delete your account?",
    text: "Your profile and chats are deleted for good, also for the people you chat with. You can't open a new account with the same login for 30 days.",
    apple:
      "To take Tact off your Apple account too, look for “Sign in with Apple” in your Apple settings.",
    keep: "Keep my account",
    action: "Delete for good",
  },
  language: {
    title: "Language",
    asPhone: "Same as the phone",
  },
  logins: {
    title: "How you sign in",
    phone: "Phone",
    listAnd: "and",
    hiddenEmail: "Connected, email hidden",
    notConnected: "Not connected",
    connect: "Connect",
    disconnect: "Disconnect",
    change: "Change",
    changeNumber: "Change your number",
    onlyYou: "Only you see this. It never shows on your profile.",
    onlyWay:
      "This is your only way in. Connect another one, so you don't lose your account if you lose this one.",
    askConnect: (kind: LoginKind) => `Connect ${login(kind)}?`,
    askDisconnect: (kind: LoginKind) => `Disconnect ${login(kind)}?`,
    askReplace: "Change your number?",
    connected: (kind: LoginKind) => `${Login(kind)} is connected.`,
    disconnected: (kind: LoginKind) => `${Login(kind)} is disconnected.`,
    replaced: "Your number is changed.",
    stillWith: (kind: LoginKind) => `You can still sign in with ${login(kind)}.`,
    confirmByCode: (number: string) => `To confirm it's you, we send a code to ${number}.`,
    yourPhone: "your phone",
    confirmFirst: (provider: Provider) => `First confirm it's you with ${providerNames[provider]}.`,
    confirmWith: (provider: Provider) => `Confirm with ${providerNames[provider]}`,
    notNow: "Not now",
    keepIt: "Keep it as it is",
    itsYou: "Thanks, it's you",
    nowTheNewOne: (provider: Provider) =>
      `Now sign in to ${providerNames[provider]} with the account you want to connect.`,
    takenTitle: "This number is on another account",
    takenText:
      "One number opens one account. If the other account is yours, sign out here and sign in with this number.",
    otherNumber: "Use another number",
    leaveIt: "Leave it as it was",
  },
}

export type Texts = typeof en
