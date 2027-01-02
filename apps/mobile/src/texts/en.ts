import type {
  AppealReason,
  DateOutcome,
  DecisionRule,
  GoodbyeLine,
  LoginKind,
  MissedAnswer,
  Move,
  Provider,
  ReportReason,
} from "@tact/api"
import type { Failure } from "../face/moves.ts"
import { oneOrMore, oneToThree } from "./plural.ts"
import { providerNames } from "./providerNames.ts"

const login = (kind: LoginKind) => (kind === "phone" ? "your phone number" : providerNames[kind])
const Login = (kind: LoginKind) => (kind === "phone" ? "Your phone number" : providerNames[kind])

/**
 * Every text of the app in English, grouped by screen. The other languages must
 * have the same ones, so a missing translation is a type error.
 */
export const en = {
  common: {
    /** Makes the screen white, to film in the dark. */
    light: "Light",
    back: "Back",
    continue: "Continue",
    tryAgain: "Try again",
    unreachable: "Can't reach Tact right now.",
  },
  /** What a button says while it does it, and what else people read while they wait. */
  /** What stops someone from going on. It stands where the thing is missing. */
  missing: {
    photo: "Add at least one photo to go on.",
    /** There is a video, but no photo. */
    photoToo: "A video alone isn't enough. Add at least one photo to go on.",
    /** All photos were refused, or wait for a person to look. */
    photoHidden: "Nobody can see these photos yet. Add a different one to go on.",
    photoComing: "Your photo is still on its way. Wait a moment.",
    one: "Pick one to go on.",
    some: "Pick at least one to go on.",
    consent: "Tick this box to go on.",
    born: "Choose the day, month and year.",
    number: "Check the number. It has to be a mobile one, with its country code, like +48.",
    code: "Type all six digits.",
    invite: "A code has six letters and numbers. Check this one again.",
  },
  offline: {
    title: "No internet right now",
    /** In the feed, before anyone was loaded. */
    people: "New people show up by themselves when it's back. Your chats are all here.",
    openChats: "Open your chats",
    /** Everywhere else. */
    other: "This loads by itself when it's back.",
    /** The internet works, but our server doesn't. */
    down: "Can't reach Tact",
    downPeople:
      "It's on our side, not your internet. We keep trying, and people show up when it works again.",
    downOther: "It's on our side, not your internet. We keep trying.",
    /** In the place of a photo in the feed. */
    photo: {
      noInternet: "Loads when the internet is back",
      down: "Loads when Tact works again",
    },
    /** Under a message or a date. */
    sends: {
      noInternet: "Sends when the internet is back",
      down: "Sends when Tact works again",
    },
    /** Under who sees them. */
    starts: {
      noInternet: "Starts when the internet is back.",
      down: "Starts when Tact works again.",
    },
    /** After `starts`, when they want to be seen less. */
    stillSeen: "Until then people can still see you.",
    /** While a message waits. `time` is like 19:40. */
    endsAt: (time: string) => `This chat ends at ${time}`,
    endsText: {
      noInternet: (name: string) =>
        `${name} gets your message only if the internet is back before then.`,
      down: (name: string) => `${name} gets your message only if Tact works again before then.`,
    },
    /** In the list of chats, like the line under it. */
    missed: "This chat has ended",
    missedText: "Your last message didn't arrive in time",
    /** Over a button that can't be pressed now. */
    needs: "You need the internet for this.",
    /** The same in the sheet of a diamond. */
    needsForNote: "You need the internet to send this. Your note stays here.",
  },
  loading: {
    /** Only for screen readers. */
    now: "Loading",
    slow: "Your connection is slow",
    slowText: "We keep trying. You don't have to do anything.",
    code: "Checking the code",
    sendCode: "Sending the code",
    signIn: "Signing you in",
    saving: "Saving",
    sending: "Sending",
    cutting: "Cutting your video",
    video: "Saving your video",
    moment: "One moment",
    /** Under someone's own words, in a chat where nobody has written yet. */
  },
  /** Other languages end these with a dot, so never put one at the end of a sentence there. */
  time: {
    minutes: (n: number) => `${n} min`,
    hours: (n: number) => `${n} h`,
    date: (day: number, month: string, year: number) => `${day} ${month} ${year}`,
  },
  problems: {
    unreachable: "Can't reach Tact right now. Try again in a moment.",
    notSaved: "That wasn't saved, so it's back as it was. Try again in a moment.",
    /** `why` is a sentence that says what to change. */
    dropped: (why: string) => `That wasn't saved. ${why}`,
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
    lastWay: "This way in has to stay.",
    banned: "This account is banned for breaking our rules.",
    tooYoung: "You need to be 18 to join.",
  },
  welcome: {
    title: "Less ghosting. More getting to\u00a0know.",
    text: "Say what you want, meet, and decide together what comes next.",
    start: "Get started",
    known: "I have an account",
  },
  /** What sets Tact apart, on three pages at the first launch and again from the settings. */
  pages: {
    dates: {
      title: "Chats that\nturn into dates",
      text: "Pick a day, a place and something to do. On the day, Tact asks you both if it's still on.",
    },
    goodbye: {
      title: "A kind goodbye beats silence",
      text: "A chat is open for a day, or longer if you both want. Not a match? Send a kind line instead of going quiet.",
    },
    showUp: {
      title: "Said yes? Then\u00a0show\u00a0up",
      text: "Miss a date once, and you get a warning. Twice, and you can't write to anyone for a day.",
    },
    skip: "Skip",
    next: "Next",
    start: "Let's go",
    close: "Done",
    place: (page: number, pages: number) => `Page ${page} of ${pages}`,
    how: "How Tact works",
  },
  /** The link that someone sends to people who are not in Tact yet, and what comes of it. */
  invite: {
    row: "Invite someone",
    rowText: "With a link you send yourself",
    text: "Someone opens your link. If you both want to, you get a chat.",
    /** Sent through other apps, with the link after it. */
    message: "I'm on Tact, a dating app where people really meet. Join me with this link.",
    yourCode: "Your code",
    /** When someone opens an invitation who has an account. */
    own: "This is your own link. Send it to someone else.",
    saidHello: "You've said hello to this person. If they like you back, you get a chat.",
    /** Also when the two can't meet, which nobody is told. */
    nobody: "This invitation doesn't work right now. Ask for a new link.",
    faceFirst: "After the face check you'll see who invited you.",
    privacy:
      "Your link shows no name and no photo. Only people who open it in Tact and passed the face check see your profile.",
    send: "Send my link",
    off: "Switch this link off",
    isOff: "Your link is off. People who still have it can join Tact, but they don't see you.",
    again: "Make a new link",
    /** Before signing up, for someone who got a link. */
    have: "I have an invitation",
    codeTitle: "Your invitation code",
    codeText: "It's on the page you came from.",
    code: "Code",
    paste: "Paste",
    without: "Join without a code",
    /** After signing up. */
    inviter: "This is who invited you",
    inviterText:
      "Say hello, and they see your profile. Otherwise they never learn that you opened their link.",
    hello: "Say hello",
    keep: "Keep it to myself",
    /** For whoever sent the link. */
    joined: "Here with your\u00a0link",
    joinedText: "They'd like to say hello. Like them back, and you have a day to talk.",
    notNow: "Not now",
    joinedWith: (name: string) => `${name} is here with your link.`,
    sayHello: (n: number) => `${n} ${oneOrMore(n, "person says", "people say")} hello`,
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
    rule: "People see your age, never the date.",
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
    title: "One person, one\u00a0account",
    text: "It's harder to vanish and come back as someone new.",
    terms:
      "Nobody in Tact sees your email or number. By continuing you agree to our [Terms](terms) and [Privacy policy](privacy).",
    with: (provider: Provider) => `Continue with ${providerNames[provider]}`,
    withPhone: "Use my phone number",
  },
  number: {
    title: "What's your number?",
    newTitle: "Your new number",
    text: "We send a code to check it's yours. Nobody in Tact sees your number.",
    /** Instead of `text` after Google or Apple. */
    why: "One number, one account. That makes it harder to come back after a ban. We send a code to check it's yours, and nobody in Tact sees it.",
    /** Under "This number is on another account". */
    taken: "One number opens one account. If that one is yours, go on with it.",
    /** After `taken`. */
    addsLogin: (provider: Provider) =>
      `If it has no ${providerNames[provider]} login yet, we add yours.`,
    openOther: "Open that account",
    notNow: "We can't send texts right now. Try again later.",
    label: "Phone number",
    otherCountry:
      "We can only text numbers from the EU, the UK, the Balkans, Ukraine, Belarus and Russia.",
    send: "Send code",
  },
  code: {
    title: "Enter the code",
    sentTo: (number: string) => `We sent it to ${number}.`,
    label: "Six digits",
    again: "Send it again",
    sentAgain: "Sent again",
  },
  name: {
    title: "What should we\u00a0call\u00a0you?",
    placeholder: "Your name",
    surprise: "Surprise me",
    text: "Your real name or any other. People see it only in a chat with you.",
    length: (min: number, max: number) => `Use ${min} to ${max} characters.`,
    contact: "Leave out numbers, links and other apps. You can share them in a chat.",
    staff: "This name sounds like someone who works at Tact. Pick another one.",
    insult: "This name can hurt people. Pick another one.",
  },
  who: {
    title: "You, and who\u00a0you\u00a0like",
    text: "So you only meet people who would like to meet you.",
    me: "I am",
    meOptions: { woman: "Woman", man: "Man", "non-binary": "Non-binary" },
    them: "I want to meet",
    themOptions: { woman: "Women", man: "Men", "non-binary": "Non-binary people" },
    shown: "Your profile shows your sex, but not who you want to meet.",
  },
  /** The steps after sign-up. "Edit profile" opens the same ones. */
  steps: {
    at: (step: number, all: number) => `Step ${step} of ${all}`,
  },
  photos: {
    title: "Show who you are",
    add: "Add a photo",
    /** For screen readers. */
    one: (n: number) => `Photo ${n}`,
    main: "Main",
    /** The phone hasn't handed over the picked photo yet. */
    getting: "Getting it",
    gettingSlowly: "Still getting it. Tap to pick another",
    checking: "Checking it",
    blurred: "Blurred",
    refused: "Not accepted",
    asked: "Someone will look",
    refusedTitle: (n: number) => `Photo ${n} can't go on your profile`,
    refusedText: "It looks like it shows sex or nudity. We don't show either.",
    askPerson: "Ask a person",
    /** After a person said no. */
    saidNo:
      "A person looked at it and says it can't be on Tact. If that is wrong, you can tell us why, once.",
    final: "A person looked at it, and the answer is final. You can add another one instead.",
    appeal: {
      open: "Tell us why",
      title: "Why is it fine?",
      text: "A person will look once more and read this. That answer is final.",
      note: "In your own words",
    },
    makeMain: "Make it the main one",
    remove: "Remove it",
    keep: "Leave it as it is",
    note: "We check photos and videos before anyone sees them. No sex or nudity.",
    problems: {
      notHandedOver:
        "Your phone couldn't give us this photo. If it is in iCloud, check your internet, or pick another one.",
      unreadable: "We can't open this one. Try another photo.",
      tooSmall: "This photo is too small to look good. Try another one.",
      noRoom: "Your profile is full. Remove a photo first.",
      tooManyToday: "That's a lot of photos for one day. Try again tomorrow.",
    },
  },
  /** The video on a profile. */
  video: {
    film: "Say hi on video",
    add: "Add a video",
    offer: "Optional, up to 30 seconds",
    yours: "Your video",
    change: "Change",
    seconds: (n: number) => `${n} ${n === 1 ? "second" : "seconds"}`,
    topics: {
      lookingFor: "What I hope for",
      aboutMe: "About me",
      evening: "A perfect evening",
    },
    tip: "Film up to a minute, keep 30 seconds",
    filming: "Filming",
    tooShort: "That was too short. Try once more.",
    start: "Start filming",
    stop: "Stop",
    cancel: "Cancel",
    notAllowed: "Allow the camera and the microphone in your phone's settings.",
    broken: "The camera doesn't work right now. Close it and try again.",
    cut: "Keep the best part",
    drag: "Drag the ends to cut it",
    begins: "Start",
    ends: "End",
    play: "Play",
    pause: "Pause",
    use: "Use this video",
    again: "Film it again",
    refusedTitle: "Your video can't go on your profile",
    keep: "Leave it as it is",
    captions: {
      title: "What you say",
      note: "Videos start without sound, so people read along.",
      cant: "Type what you say. We spread it over the video.",
      placeholder: "Hi, I'm…",
      at: (time: string) => `At ${time}`,
      none: "No captions",
      edit: "Captions",
    },
    problems: {
      unreadable: "We can't use this one. Film it again.",
      tooSmall: "This one is too small. Film it again.",
      noRoom: "It didn't work. Film it again.",
      tooManyToday: "That's a lot for one day. Try again tomorrow.",
    },
  },
  line: {
    title: "Say it your way",
    text: "One true thing is easier to answer than a clever one.",
    look: "Your look",
    looks: {
      burgundy: "Burgundy",
      plum: "Plum",
      night: "Night",
      forest: "Forest",
      amber: "Amber",
      smoke: "Smoke",
    },
    starts: "How to begin",
    /** `start` stands over the field, and `example` in it until they write. */
    starters: {
      sundays: {
        name: "Sundays",
        start: "A good Sunday is",
        example: "Late ramen, a long walk, and someone who asks good questions.",
      },
      proud: {
        name: "Proud of",
        start: "I'm proud of",
        example: "Learning to swim at 29, and not quitting after week one.",
      },
      learning: {
        name: "Learning",
        start: "I'm still learning",
        example: "To cook for more than one person.",
      },
    },
    contact: "Leave out numbers, links and other apps. You can share them in a chat.",
    insult: "This can hurt people. Say it another way.",
    length: "That's a bit too long.",
  },
  attracts: {
    title: "What attracts you?",
    text: "Pick all you like. Everyone sees these.",
    byDay: "By day",
    afterDark: "After dark",
    tastes: {
      conversation: "Good talks",
      humor: "Humor",
      curiosity: "Curiosity",
      music: "Good music",
      voice: "A nice voice",
      dancing: "Dancing",
      cooking: "Cooking",
      adventures: "Adventures",
      animals: "Loves animals",
      movies: "Movies",
      cuddles: "Cuddles",
      singing: "Loves to sing",
      hands: "Good with hands",
      neighbors: "Waking the neighbors",
      breakfast: "Breakfast",
      kisses: "Slow kisses",
      teasing: "Being teased",
      leading: "Taking the lead",
      following: "Letting you lead",
      nightSwims: "Night swims",
      massages: "Long massages",
      losingAtCards: "Losing at cards",
      blindfolds: "Blindfolds",
      whispering: "Whispers in the ear",
      knots: "Tying knots",
      upLate: "Up all night",
    },
  },
  hereFor: {
    title: "What are you hoping\u00a0for?",
    text: "People see your answer before they like you.",
    options: {
      date: "A date",
      longTerm: "Long term",
      casual: "Something casual",
      friends: "New friends",
      talking: "Just talking",
      letsSee: "Let's see",
    },
  },
  basics: {
    title: "A few basics",
    speak: "I speak",
    more: "More",
    languagesDone: "Done",
    drinking: "Drinking",
    drinkingOptions: { never: "Never", sometimes: "Sometimes", often: "Often" },
    height: "Height",
    centimeters: (n: number) => `${n} cm`,
    notSet: "Not set",
    leaveOut: "Leave it out",
    signs: {
      aries: "Aries",
      taurus: "Taurus",
      gemini: "Gemini",
      cancer: "Cancer",
      leo: "Leo",
      virgo: "Virgo",
      libra: "Libra",
      scorpio: "Scorpio",
      sagittarius: "Sagittarius",
      capricorn: "Capricorn",
      aquarius: "Aquarius",
      pisces: "Pisces",
    },
    showSign: "Show it",
    signShown: "Shown",
    done: "Start browsing",
  },
  /** The own profile, the way it looks from inside. */
  you: {
    title: "You",
    unseen: "Nobody sees you yet",
    needsCheck: "Pass the face check to be seen",
    needsPhoto: "Add a photo to be seen",
    photoChecked: "We're still checking your photo",
    /** What they said about themselves, so in their own words, unlike in the feed. */
    hereFor: {
      date: "Here for a date",
      longTerm: "Hoping for long term",
      casual: "Here for something casual",
      friends: "Here for new friends",
      talking: "Here just to talk",
      letsSee: "Here to see what happens",
    },
    edit: "Edit profile",
  },
  edit: {
    photos: "Photos and video",
    photoCount: (n: number) => `${n} ${oneOrMore(n, "photo", "photos")}`,
    line: "Your line",
    attracts: "What attracts you",
    hereFor: "What you hope for",
    basics: "The basics",
    name: "Your name",
    nothing: "Nothing yet",
    pickOne: "Pick at least one.",
    /** After the number of photos. */
    andVideo: (photos: string) => `${photos}, a video`,
    onlyVideo: "A video",
  },
  feed: {
    title: "People",
    online: "online",
    away: (km: number) => `${km} km away`,
    photosLater: "Photos after a match",
    /** On the first photo, about something that both picked. */
    both: {
      conversation: "You both like good talks",
      humor: "You both like humor",
      curiosity: "You both like curiosity",
      music: "You both like good music",
      voice: "You both like a nice voice",
      dancing: "You both like dancing",
      cooking: "You both like cooking",
      adventures: "You both like adventures",
      animals: "You both love animals",
      movies: "You both like movies",
      cuddles: "You both like cuddles",
      singing: "You both like singing",
      hands: "You both like people who are good with their hands",
      neighbors: "You both like waking the neighbors",
      breakfast: "You both like staying for breakfast",
      kisses: "You both like slow kisses",
      teasing: "You both like being teased",
      leading: "You both like taking the lead",
      following: "You both like letting someone lead",
      nightSwims: "You both like night swims",
      massages: "You both like long massages",
      losingAtCards: "You both like losing at cards",
      blindfolds: "You both like blindfolds",
      whispering: "You both like whispers in the ear",
      knots: "You both like tying knots",
      upLate: "You both like staying up all night",
    },
    hereFor: {
      date: "Here for a date",
      longTerm: "Hoping for long term",
      casual: "Here for something casual",
      friends: "Here for new friends",
      talking: "Here just to talk",
      letsSee: "Here to see what happens",
    },
    drinking: { never: "Not drinking", sometimes: "Drinks sometimes", often: "Drinks often" },
    attracts: "What attracts me",
    /** For screen readers. Others see a heart. */
    alsoYours: (what: string) => `${what}, you both picked this`,
    said: "People I met say",
    tapToSee: "Tap to see",
    like: "Like",
    /** The rest of this group up to "personBefore" is for screen readers. */
    liked: "You liked them",
    more: "More about them",
    video: "The video",
    soundOn: "Turn the sound on",
    soundOff: "Turn the sound off",
    page: (at: number, all: number) => `Page ${at} of ${all}`,
    nextPage: "Next page",
    nextPerson: "Next person",
    personBefore: "Person before",
    end: "That's everyone for\u00a0now",
    endText: "New people show up here as they join.",
    goBack: "Swipe down to go back.",
    toFirst: "Look through them again",
    /** Instead of `end`, when they saw enough for a day. */
    full: "That's all for\u00a0today",
    /** `wait` is like "5 h". Some languages end that with a dot of its own. */
    fullText: (wait: string) => `More people come in ${wait}.`,
    /** Follows `fullText`, there and with the filters. */
    onlyToday: "Until then, filters only work among the people from today.",
    /** After many people without a like. */
    rest: {
      title: "Time for a break?",
      text: (people: number) =>
        `Nobody was right for you among the last ${people}\u00a0people. That's fine. A short rest helps, and people stay here until you're back.`,
      chats: "To my chats",
      goOn: "Keep looking",
    },
    changeFilters: "Change filters",
    /** Instead of `hereFor`, when both picked the same. */
    bothHereFor: {
      date: "You both hope for a date",
      longTerm: "You both hope for long term",
      casual: "You both hope for something casual",
      friends: "You both hope for new friends",
      talking: "You both just want to talk",
      letsSee: "You both want to see what happens",
    },
  },
  /** Notes that open a chat, and the shop. */
  diamonds: {
    title: "Diamonds",
    forNote: "For a note before a match",
    /** For screen readers, like "note" and "pack". */
    open: "Send a diamond",
    noteTitle: "Write to them first",
    noteText: "No match needed. You can write again once they reply.",
    note: "Your note",
    send: "Send",
    buyMore: "Buy diamonds",
    notNow: "Not now",
    notPossible: "You can't write to them right now. You still have your diamond.",
    notSent: "It may not have gone out. Try again, it won't cost another diamond.",
    shopTitle: "Write to them first",
    shopText: "One diamond sends one note, before a match.",
    pack: (n: number) => `${n} ${oneOrMore(n, "diamond", "diamonds")}`,
    buy: "Buy",
    testPrices: "Test prices. Nothing is charged.",
    pending: "Your payment isn't through yet. The diamonds come by themselves after that.",
    onTheWay: "Your diamonds are on the way. They come as soon as Tact gets through.",
    notBought: "The store didn't take the purchase. Try again.",
  },
  match: {
    title: (name: string) => `You and ${name} like each\u00a0other`,
    text: "You have a day to say hello. Agree on a date, or both keep the chat, and it stays.",
    talk: "Say hello",
    browse: "Keep browsing",
    both: (hope: string, like: string) =>
      `${hope}, and ${like.charAt(0).toLowerCase()}${like.slice(1)}.`,
  },
  filters: {
    title: "Who shows up",
    open: "Filters",
    close: "Close the filters",
    distance: "Distance",
    anyDistance: "Any distance",
    upTo: (km: number) => `Up to ${km} km`,
    /** On the button before the phone asks for the location. Apple refuses words like "Allow" or "Enable" there. */
    setDistance: "Set distance",
    usesLocation: "This uses your location.",
    age: "Age",
    ages: (from: string, to: string) => `${from} to ${to}`,
    youngest: "Youngest age",
    oldest: "Oldest age",
    show: "Show people",
  },
  /** Before the phone asks for the location. */
  location: {
    title: "See how far away people are",
    text: "Your phone will ask for your location.",
  },
  /** In short what the terms say about it. */
  rules: {
    title: "The rules",
    read: "Read the rules",
    short: "Be kind, be yourself, and take a no for a no.",
    parts: [
      {
        title: "How we treat each other",
        lines: [
          "No threats, harassment, stalking or hate.",
          "No pressure for sex, and no sexual words or pictures that the other person doesn't want.",
          "Don't save or share other people's profiles, photos or chats.",
        ],
      },
      {
        title: "Your profile",
        lines: [
          "It shows you. No photos of other people, and no pretending to be someone else.",
          "No nudity and no sex. Revealing photos are allowed, but they are marked 18+ and blurred.",
          "No contact details, links or insults in your name or profile.",
          "Nothing sexual that involves minors, ever.",
        ],
      },
      {
        title: "What Tact is not for",
        lines: [
          "Asking for money, scams and blackmail.",
          "Sex or company for money or gifts.",
          "Ads and spam.",
          "Encouraging violence, suicide or self-harm.",
          "Bots, copying profiles in bulk, and breaking in.",
          "Anything else that is against the law.",
        ],
      },
      {
        title: "When someone breaks them",
        lines: [
          "Report them from their profile or your chat.",
          "We can blur or remove something, warn someone, limit what they can do, ask for a new face check, or close the account.",
          "If you are in danger, call 112.",
        ],
      },
    ],
  },
  notifications: {
    title: "Notifications",
    options: {
      onlyNew: {
        title: "Only that it's new",
        text: "Nobody who sees your phone learns who wrote.",
      },
      withName: { title: "With the name", text: "Still never the message itself." },
      nothing: { title: "Nothing", text: "You see new messages when you open the app." },
    },
    /** In the settings: what was chosen, or that the phone doesn't allow it. */
    now: {
      onlyNew: "Only “New message”",
      withName: "“New message” with the name",
      nothing: "Nothing",
    },
    notYet: "Not turned on yet",
    /** In a chat, for someone who waits for an answer. */
    know: (name: string) => `Know when ${name} answers`,
    willAsk: "Your phone will ask to allow notifications.",
    off: "Notifications from Tact are off in your phone's settings.",
    /** How Android calls these notifications in its settings. */
    channel: "Messages and dates",
    /** Under the choices. */
    dates:
      "Before a date you get a reminder, and you hear if it's cancelled. Neither shows a name.",
  },
  seenBy: {
    title: "Who sees you",
    options: {
      everyone: { title: "Everyone", text: "People see your profile with your photos." },
      withoutPhotos: {
        title: "Everyone, without photos",
        text: "Your photos and video appear only after a match.",
      },
      nobody: {
        title: "Nobody new",
        text: "Your chats stay open and you can look around. To like someone, choose one of the other two.",
      },
    },
    /** In the settings. The other two are called like in `options`. */
    everyoneNow: "Everyone, with your photos",
    nobodyYet: "Nobody, until you pass the face check",
    blocked: "People you blocked never see you.",
  },
  chats: {
    title: "Chats",
    titleNew: "Chats, something is new",
    new: (n: number) => `${n} new`,
    /** Until they open the chat of a match for the first time. */
    match: "You like each other",
    yourTurn: "Your turn",
    /** The app puts a dot after it when `yourTurn` follows. */
    newMessages: (n: number) => `${n} new ${oneOrMore(n, "message", "messages")}`,
    kept: "You both keep this chat",
    saidGoodbye: "Said goodbye",
    paused: "On hold for now",
    tapToRead: "Tap to read it",
    /** Instead of the chats, after a moderator asked for one. */
    needsCheck: "We need a new face check",
    closedUntil: "Your chats are closed until you pass",
  },
  /** The chat where only the app writes. */
  tact: {
    about: "Messages from the app",
    first: "How chats open, stay and end",
    welcome: "Welcome to Tact.",
    howChats: (diamonds: boolean) =>
      `A chat opens when you both like each other${diamonds ? ", or when you send a diamond" : ""}. You have a day to say hello. Agree on a date, or both keep the chat, and it stays. When it ends, neither of you can see it any more. We keep a locked copy, with its photos and videos, for 90 days, in case someone reports a problem or the law requires it.`,
    howGoodbye:
      "Changed your mind about someone? Send a short goodbye, so nobody is left waiting. You may see each other again after a while, and a new chat opens only if you both send a heart. Never want to see someone again? Block them.",
    howReport:
      'Something wasn\'t right? You can report someone for 90 days after your chat ended, in the settings under "Blocked people".',
    faceCheck:
      "One thing is missing: the face check. Until you pass, nobody sees you, and you can't like or write.",
    noReply: "You can't write back here.",
  },
  lastCall: {
    title: "It's your turn",
    hours: (n: number) => `This chat is open for ${n} more ${oneOrMore(n, "hour", "hours")}.`,
    minutes: (n: number) => `This chat is open for ${n} more ${oneOrMore(n, "minute", "minutes")}.`,
    goodbye: "Say goodbye",
    answer: "Answer",
  },
  /** A note in a chat that has just begun. */
  deeper: {
    title: "A question to go a little deeper",
    ask: (name: string) => `Ask ${name}`,
    /** Sent as the person's own message, so they must fit everyone. */
    questions: [
      "What did you love doing at ten that you still do?",
      "What small thing makes your day better?",
      "Where do you go when you need some quiet?",
      "What would you learn if you had a whole year for it?",
      "Which corner of the city feels like yours?",
      "What do your friends come to you for?",
      "What do you see differently now than five years ago?",
      "Which evening would you like to live through again?",
    ],
  },
  /** Lies over the app while someone records the screen, or after a screenshot. */
  cover: {
    recording: "Recording is on",
    recordingText: "Profiles and chats stay covered until you stop it.",
    screenshot: "No screenshots, please",
    screenshotText: "Chats and profiles come out blank in screenshots, yours too.",
    back: "Go back",
  },
  goodbye: {
    title: (name: string) => `Say goodbye to ${name}`,
    text: (name: string) =>
      `${name} gets one line and isn't left waiting. Then the chat disappears for you both. We keep a locked copy for 90 days.`,
    lines: {
      noMatch: "Nice talking, but not a match for me.",
      metSomeone: "I met someone. Thanks for the chat.",
      badTime: "Not a good time for me. Take care.",
    } satisfies Record<GoodbyeLine, string>,
    send: "Send and end chat",
    back: "Back to chat",
    gotTitle: (name: string) => `${name} said goodbye`,
    gotText: "The chat is gone for you both. We keep a locked copy for 90 days.",
    toPeople: "Back to people nearby",
  },
  /** Leaving someone, from a chat or from the feed. */
  safety: {
    /** For screen readers, like the next one. */
    open: "Safety options",
    more: "Block or report",
    title: "You can leave at\u00a0any\u00a0time",
    text: (name: string) => `${name} gets one line from you, then the chat is gone.`,
    wrong: "Something felt wrong?",
    block: "Block",
    blockHint: "They get no goodbye and can't see you again.",
    report: "Report",
    reportHint: "Blocks them and sends us a copy of the chat.",
    /** From here on for someone from the feed, without a chat. */
    personTitle: "Don't want to see this person?",
    personBlockHint: "You won't see each other again.",
    personReportHint: "Blocks them and sends us a copy of the profile.",
  },
  report: {
    title: "What happened?",
    text: "We get a copy of their profile, and of your chat if you had one. They don't find out that it was you.",
    /** The same when there is no chat any more. */
    over: "Your chat is gone, so please tell us below what happened. We get a copy of their profile. They don't find out that it was you.",
    /** Added when they came from a profile. */
    page: "We also see which page of the profile you were on.",
    open: "Report this person",
    reasons: {
      threats: "Threats or insults",
      sexual: "Sexual content I didn't want",
      fake: "Not who they say they are",
      money: "Asks for money or sells something",
      under18: "Seems to be under 18",
      other: "Something else",
    } satisfies Record<ReportReason, string>,
    note: "Anything to add?",
    send: "Report and block",
    doneTitle: "Thanks for telling\u00a0us",
    doneText: "A person will read your report. The two of you won't see each other again.",
    done: "Done",
  },
  decision: {
    /** What a decision was about, as the person it is about reads it. */
    rules: {
      threats: "Threats or insults",
      sexual: "Unwanted sexual content",
      fake: "Pretending to be someone else",
      money: "Asking for money or selling something",
      under18: "Being under 18",
      other: "Breaking our rules in another way",
      missedDate: "A missed date",
      cancelled: "Cancelling dates again and again",
    } satisfies Record<DecisionRule, string>,
    about: "What it was about",
    note: "From the moderator",
    byPerson: "A person decided this, not a computer.",
    askAgain: "Ask for another look",
    tooLate: "The time to ask for another look is over.",
    waiting: {
      title: "We will look again",
      text: "A person will read what you wrote. We will write to you here, usually within three days and after 14 days at the latest.",
    },
  },
  /** Instead of the whole app, when it is too old for the server. */
  update: {
    title: "Tact has a new\u00a0version",
    text: "This one is too old to go\u00a0on. The update takes a moment, and your account stays as it\u00a0is.",
    button: "Update Tact",
  },
  closed: {
    title: "Your account is closed",
    text: "A moderator checked it and closed this account.",
    again: "Signing in again brings you back here.",
    finalTitle: "It stays closed",
    finalText:
      "We looked at everything again and agree with the first decision. We won't reopen this account.",
    gone: "Your profile is gone from Tact, and nobody can see it.",
    byEmail:
      "If you think that's wrong, write to us by email. You'll find the address in our terms.",
  },
  appeal: {
    title: "What did we get wrong?",
    reasons: {
      notMe: "It wasn't me",
      joke: "It was a joke",
      revenge: "Someone is getting back at me",
      other: "Something else",
    } satisfies Record<AppealReason, string>,
    note: "Anything to add?",
    send: "Send",
    notNow: "Not now",
  },
  /** Dates for which somebody waited in vain. */
  missed: {
    /** For the one who came, after some time alone. */
    alone: (name: string) =>
      `You've been here for 20 minutes. Maybe ${name} is just late. Send a message and ask.`,
    keepWaiting: "Keep waiting",
    before: {
      title: "Before you send this",
      text: (name: string) =>
        `We'll ask ${name} what happened. ${name} can guess that it came from you.`,
      send: "Send",
    },
    /** For the other one, the day after. `on` is one of `onWeekdays`, and `place` can be empty. */
    question: {
      title: "Did you miss your\u00a0date?",
      text: (on: string, time: string, place: string) =>
        `It was on ${on} at ${time}${place && `, ${place}`}.`,
      answers: {
        missed: "I missed it",
        wasThere: "I was there",
        calledOff: "We called it off",
        notSafe: "I didn't feel safe",
      } satisfies Record<MissedAnswer, string>,
    },
    /** After "I didn't feel safe". */
    notSafe: {
      title: "This never counts against you",
      text: "If you want, block or report the other person, from the chat or under “Blocked people” in the settings.",
    },
    warning: {
      title: "Please don't leave people waiting",
      text: (on: string) => `You missed your date on ${on}. This is a warning.`,
      cancel: "If you can't come, cancel before the date starts. Then it isn't a missed date.",
      next: "If you miss another date within 14 days, you can't write to anyone for 24 hours.",
      automatic: "This warning was sent automatically. If you ask, a person looks at it.",
      byPerson: "A person on our team checked it.",
    },
    /** `until` is like in "Open until tomorrow, 19:40". */
    pause: {
      title: (until: string) => `You can't write until ${until}`,
      twice: "You missed two dates in 14 days. A person on our team checked it.",
      often: "You missed more than two dates in 14 days. A person on our team checked it.",
      chats: "Your chats lose no time, and you can still confirm or cancel a date.",
      ifYouAsk: "If you ask, you can write until we've answered.",
    },
    /** In the sheet for cancelling, and before a goodbye, when it would be one too many. */
    cancelling: {
      warning:
        "It would be your third date in 14 days that you cancel less than a day before. After that, you can't plan new ones for a week.",
      cancelIt: "Cancel it",
      notSafe: "I don't feel safe",
    },
    /** After that. `until` is like in "Open until tomorrow, 19:40". */
    noDates: {
      title: (until: string) => `No new dates until ${until}`,
      text: "You cancelled three dates in 14 days, each less than a day before.",
      which: (dates: string) => `The dates: ${dates}.`,
      stays: "You can still write to everyone, and dates you already agreed on stay.",
      ifYouAsk:
        "This happened automatically. If you ask, a person looks at it, and you can plan dates until we've answered.",
      /** For the other person, in the chat. */
      theirTitle: (name: string) => `No new dates with ${name} yet`,
      theirText: (name: string, until: string) =>
        `${name} isn't planning any until ${until}. You can keep writing.`,
    },
    /** Instead of the field in a chat, and when they want to write to someone new. */
    writeAgain: (until: string) => `You can write again ${until}.`,
  },
  safetyNews: {
    gotIt: "Got it",
    warning: {
      title: "This is a warning",
      text: "A moderator read a report about you and found that you broke our rules. If it happens again, we can close your account.",
    },
    warningStays: {
      title: "The warning stays",
      text: "We looked at everything again and agree with the first decision.",
    },
    checkStays: {
      title: "We still need the face check",
      text: "We looked at everything again and agree with the first decision. Nobody sees you until you pass.",
    },
    wrong: {
      title: "We got it wrong",
      text: "We looked at everything again and disagree with our first decision. We are sorry. This stays off your record.",
      back: "Your profile is back.",
      photoBack: "Your photo or video can be seen again.",
      action: "Back to Tact",
    },
    photo: {
      title: "We took down a photo or your video",
      text: "A moderator found that it can't be on Tact. You can ask for another look in your photos.",
      action: "See my photos",
    },
    photoStays: {
      title: "It can't be on Tact",
      text: "A person looked at your photo or video once more and agrees with the first decision. This answer is final.",
    },
    chatPhoto: {
      title: "We took down something from a chat",
      text: "A moderator found that this photo or video can't be on Tact. We deleted it, and the other person never saw it. We can't look at it again. If you disagree, you can complain to the authorities or go to court.",
    },
    answer: {
      title: "We read your report",
      about: (name: string) => `Your report about ${name}.`,
      acted: "Thank you. We did something about it. What it was stays between us and them.",
      nothing:
        "Thank you. We found nothing that breaks our rules. The two of you still won't see each other again.",
    },
  },
  blocked: {
    title: "Blocked people",
    nobody: "Nobody yet",
    count: (n: number) => `${n} ${oneOrMore(n, "person", "people")}`,
    unblock: "Unblock",
    /** For screen readers. `who` is a name or an age. */
    unblockWho: (who: string) => `Unblock: ${who}`,
    footer: "They can't see you, and you can't see them.",
    ended: "Chats that ended",
    endedText:
      "You can report someone for 90 days after your chat ended. Then the name goes from here too.",
    report: "Report",
    reportWho: (who: string) => `Report: ${who}`,
  },
  /** The profile behind a chat. */
  person: {
    /** Only for screen readers. */
    open: (name: string) => `Open ${name}'s profile`,
    goneTitle: "This profile can't be seen now",
    goneText: "The chat has ended, or the profile is hidden.",
  },
  chat: {
    back: "Back to chats",
    connecting: "Connecting",
    noLimit: "No end time",
    endsNow: "Disappearing now",
    /** `when` is one of the two below or a day, with a time. */
    openUntil: (when: string) => `Open until ${when}`,
    today: "today",
    tomorrow: "tomorrow",
    goneTitle: "This chat is gone",
    goneText: "It ended for you both.",
    keep: "Keep this chat",
    undoKeep: "Asked to keep it. Undo",
    theyKeep: (name: string) => `${name} wants to keep this chat. Keep\u00a0it`,
    tooMany: (wait: string) => `Too many messages. You can send more in ${wait}.`,
    message: "Write a message",
    send: "Send",
    paused: "This chat is paused. You can't write right now.",
    waits: (name: string) => `You can write again once ${name} replies.`,
  },
  /** Before a phone number is sent. */
  shareNumber: {
    title: "Share this phone\u00a0number?",
    text: (name: string) =>
      `With it, ${name} can still reach you when this chat is gone, even if you block them.`,
    /** For someone from the feed. Their name isn't known yet. */
    personText: "With it, they can still reach you when the chat is gone, even if you block them.",
    notYet: "Not yet",
    send: "Yes, send it",
  },
  /** Photos in a chat. */
  shareHandle: {
    /** Without an app when nothing says which one it is for. */
    title: (app: string | null) => (app === null ? "Share your username?" : `Share your ${app}?`),
    text: (name: string) =>
      `There, ${name} can still write to you if you block them here, and we can't help when something goes wrong.`,
    /** For someone from the feed. */
    personText:
      "There, they can still write to you if you block them here, and we can't help when something goes wrong.",
  },
  links: {
    hidden: "A message with a link",
    open: "Tap to see it",
    close: "Close",
    title: "This message has a link",
    text: "It leads out of Tact, and we don't know what is there. Never type a password, a code or your card number on a page like this.",
    /** Instead of `text`, when the address imitates another one. */
    imitates:
      "Careful: this address has letters that only look like others, a common way to copy a known page. Never type a password, a code or your card number there.",
    show: "Show the message",
    wrong: (name: string) => `Block or report ${name}`,
  },
  money: {
    title: (name: string) => `Is ${name} asking for money?`,
    text: "Never send money or BLIK codes to someone you haven't met, whatever the reason.",
    fine: "It's fine",
    wrong: "Block or report",
  },
  chatPhoto: {
    take: "Take a photo",
    turn: "Turn the camera round",
    close: "Close the camera",
    look: "Look before you send",
    again: "Take another",
    notAllowed: "Allow the camera in your phone's settings.",
    yours: "Your photo",
    theirs: "A photo",
    closePhoto: "Close the photo",
    checking: "This photo is being checked",
    refused: "This photo can't be on Tact",
    drop: "Delete",
    final: "A person has said no to this photo before. That answer is final.",
    problems: {
      unreadable: "This photo didn't work. Take another one.",
      tooSmall: "This photo didn't work. Take another one.",
      tooManyToday: "That's a lot of photos for one day. Try again tomorrow.",
      refused: "It looks like it shows sex or nudity. We don't show either.",
      notNow: "This photo can't go out right now.",
      gone: "This chat is over.",
      unreachable: "Not sent.",
    },
  },
  /** Dates that people agree on in a chat. */
  dates: {
    /** From Sunday on. */
    weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    /** The same, as they stand in "askTitle". */
    onWeekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    /** The same, above the number of the day. */
    shortWeekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    /** `weekday` is a short one, and `day` the day of the month. */
    day: (weekday: string, day: number) => `${weekday} ${day}`,
    /** `day` is a long weekday or the text above. */
    at: (day: string, time: string) => `${day}, ${time}`,
    parts: { morning: "Morning", noon: "Noon", evening: "Evening", night: "Night" },
    ideas: {
      coffee: "Coffee",
      records: "Records",
      walk: "A walk",
      dessert: "Dessert",
      movie: "Movie",
      dinner: "Dinner",
      museum: "Museum",
      bowling: "Bowling",
      concert: "Concert",
    },
    /** The same, as they stand in "askTitleFor". */
    forIdeas: {
      coffee: "coffee",
      records: "records",
      walk: "a\u00a0walk",
      dessert: "dessert",
      movie: "a\u00a0movie",
      dinner: "dinner",
      museum: "a\u00a0museum",
      bowling: "bowling",
      concert: "a\u00a0concert",
    },
    /** Starts with one of `onWeekdays`. */
    askTitle: (on: string, time: string) => `${on} at ${time}?`,
    askTitleFor: (on: string, time: string, idea: string) => `${on} at ${time}, ${idea}?`,
    /** Like "Fri 2 at 19:00", next to others. `day` is a short weekday with its number. */
    shortAt: (day: string, time: string) => `${day} at ${time}`,
    /** The title of the sheet until a time is picked. */
    whenFree: "When are you free?",
    /** `times` is one time or two with a comma, like "Fri 19:00". */
    or: (times: string, last: string) => `${times} or ${last}`,
    askTimes: (times: string) => `${times}?`,
    askTimesFor: (times: string, idea: string) => `${times}, ${idea}?`,
    /** Under the title, once several times are picked. */
    theyPick: (name: string) =>
      `${name} picks one, and it's a date. So offer only times when you're free.`,
    allPicked: "That's all three.",
    /** On the own card. */
    theyPickOne: (name: string) => `${name} picks one of these.`,
    /** On the card of whoever was asked. */
    pickTime: "Tap a time, and it's a date.",
    /** After "pickTime", when they had offered something themselves. */
    replaces: "This replaces what you offered.",
    /** A button, next to "yes" and "no". */
    anotherTime: "Suggest another time",
    anotherTitle: "Another time?",
    /** `times` is a list like "Fri 19:00, Sat 18:00". */
    theyOffered: (name: string, times: string) => `${name} offered ${times}.`,
    /** Instead of "ask", as an answer. */
    suggest: (name: string) => `Suggest it to ${name}`,
    theySuggest: (name: string) => `${name} suggests another time`,
    youSuggest: "You suggested another time",
    /** Two or three. "unanswered" follows. */
    severalTimes: (n: number) => `${n} times`,
    /** Two or three. */
    timesToPick: (n: number) => `${n} times to choose from`,
    whichDay: "Day",
    whichPart: "Part of the day",
    whichTime: "Time",
    whichIdea: "Idea",
    place: "A public place",
    ask: (name: string) => `Ask ${name}`,
    theyAsk: (name: string) => `${name} asks you out`,
    youAsk: (name: string) => `You asked ${name} out`,
    notNow: "Not now",
    change: "Change it",
    takeBack: "Take it back",
    no: "Not this time",
    yes: "Yes, let's",
    /** Large on a card, when they left out what to do. */
    justMeet: "A date",
    /** Quiet lines in the chat. */
    youSaidNo: "You said not this time.",
    theySaidNo: (name: string) => `${name} can't this time.`,
    youCancelled: "You cancelled the date.",
    theyCancelled: (name: string) => `${name} cancelled the date.`,
    itsADate: "It's a date",
    details: "Details",
    detailsTitle: (name: string) => `Your date with ${name}`,
    when: "When",
    idea: "Idea",
    where: "Place",
    thisChat: "This chat",
    openUntil: "Open until after your date",
    back: "Back to the chat",
    cancel: "Cancel this date",
    cancelTitle: "Cancel the date?",
    cancelText: (name: string) =>
      `${name} sees it right away. Your chat stays open for another 24 hours.`,
    cancelAndAsk: "Cancel and pick another day",
    onlyCancel: "Just cancel",
    keepIt: "Keep the date",
    /** In the list of chats. `when` is a short day and a time. */
    listed: (when: string) => `Date on ${when}`,
    asksYouOut: "Asks you out",
    stillOn: "Still on?",
    howWasIt: "How did it go?",
    /** The evening before a date in the morning. */
    stillOnTomorrow: "Still on for tomorrow?",
    stillOnFor: {
      morning: "Still on for this morning?",
      noon: "Still on for this afternoon?",
      evening: "Still on for this evening?",
      night: "Still on for tonight?",
    },
    sameQuestion: (name: string) => `${name} gets the same question.`,
    coming: "I'll be there",
    notComing: "I can't make it, suggest another day",
    bothComing: (name: string) => `${name} will be there too`,
    youAreComing: "See you there",
    notAnswered: (name: string) => `${name} hasn't answered yet.`,
    /** After a day and a time. */
    unanswered: "no answer yet",
    howTitle: (name: string) => `Would you like to see ${name} again?`,
    howText: (name: string) =>
      `${name} gets the same question. A yes shows only if you both say it.`,
    yesAgain: { title: "Yes, I would", text: "Your chat stays open." },
    notAgain: { title: "Not for me", text: "You choose a kind goodbye." },
    onlyWe: (name: string) => `Only we see this. ${name} is asked too.`,
    itDidNot: { title: "It didn't happen", text: "Pick another day, or tell us why." },
    feltWrong: "Something felt wrong? Block or report",
    whyTitle: "Why didn't it happen?",
    outcomes: {
      moved: "We moved it to another day",
      cancelledTogether: "We agreed to cancel",
      iCouldNot: "I couldn't make it",
      theyDidNotCome: "They didn't come",
    } satisfies Record<Exclude<DateOutcome, "liked" | "notForMe">, string>,
    bothLiked: "You both want to meet again",
    bothLikedText: "This chat has no end time now. Take it at your own pace.",
    bothLikedScreen:
      "This chat has no end time now. Take it at your own pace, and plan the next date whenever you like.",
    planNext: "Plan the next one",
    /** After some messages. */
    /** The app noticed it in the chat. `on` is one of `onWeekdays`. */
    agreedOn: (on: string) => `Did you just agree on ${on}?`,
    setItUp: "Set it up so this chat stays open.",
    yesSetUp: "Yes, set it up",
    want: (name: string) => `Want to meet ${name}?`,
    notYet: "Not yet",
    answer: "Answer",
    problems: {
      time: "That time is over. Pick another one.",
      tooMany: "You asked a lot today. Try again tomorrow.",
    },
    /** After a weekday, like in "Saturday morning". */
    inParts: { morning: "morning", noon: "afternoon", evening: "evening", night: "night" },
    dayPart: (weekday: string, part: string) => `${weekday} ${part}`,
    /** Under the card. `on` is one of `onWeekdays`. */
    weAsk: (on: string, part: string) => `On ${on} ${part} we ask you both if it's still on.`,
    tellFriend: "Tell a friend where you'll be.",
    /** Starts with one of `ideas`, or null. A place can follow it. */
    what: (idea: string | null, name: string, time: string) =>
      `${idea ?? "Your date"} with ${name} at ${time}`,
    enjoy: "Put the phone away and enjoy it.",
    /** In the sheet, and then on the map. */
    pickPlace: "Pick a place on the map",
    changePlace: "Change",
    removePlace: "Remove the place",
    whereToMeet: "Where do you want to meet?",
    searchPlace: "Search or type a place",
    findPlace: "Search, or move the map until the pin is at the right place.",
    bothShow: "With a place on the map, you can both show that you came.",
    meetHere: "Meet here",
    withoutPlace: "Go without a place",
    /** What they typed, when they don't want any of the places that were found. */
    onlyName: (place: string) => `Use “${place}” without the map`,
    /** When nobody knows what the place is called. */
    pinned: "The place on the map",
    openMaps: "Open in maps",
    seeOnMap: "See it on the map",
    /** Under the card, before the day. */
    tapHere: "Tap “I'm here” when you arrive.",
    /** Instead of that, until they answer. Then the phone taps it, once they opened Tact on the way. */
    offerTap: "Shall we tap “I'm here” for you?",
    offerTapText: (name: string) =>
      `Open Tact on your way, up to two hours before. Your phone then looks where it is until you arrive, also when it's locked, and tells ${name}. We only learn a yes, never where you are.`,
    /** The same from two hours before it on, below the button "I'm here". */
    offerNowText: (name: string) =>
      `You can lock your phone then. It looks where it is until you arrive, and tells ${name}. We only learn a yes, never where you are.`,
    /** On the strip at the top of the chat, where only one short line fits. */
    weTapAt: (time: string) => `${time}. We'll tap “I'm here” for you`,
    tapForMe: "Yes, do it for me",
    tapMyself: "I'll tap it myself",
    weTapHere: "Open Tact on your way. We'll tap “I'm here” for you.",
    /** Around the time of the date. */
    lockNow:
      "You can lock your phone now. We'll tap it for you when you arrive. We only learn a yes, never where you are.",
    /** What Android shows for as long as the phone looks. */
    watching: {
      title: "On your way",
      text: "Tact notices when you arrive, and then stops looking.",
    },
    /** In the details, after "I'll tap it myself". */
    offerAgain: "Tap “I'm here” for me",
    cancelInTime: "If you can't come, cancel before it starts.",
    /** On the card, around the time of the date. */
    imHere: "I'm here",
    looking: "Looking where you are",
    /** Instead of being counted as there. */
    notThere: { title: "You're not there yet", text: "Tap again when you're at the place." },
    writeIfLate: (name: string) => `Late? Write to ${name}, so nobody has to wonder.`,
    notAllowed: {
      title: "Tact can't check where you are",
      text: "Allow your exact location, then tap again.",
    },
    notSure: {
      title: "Your phone isn't sure where it is",
      text: "Wait a moment or go outside, then tap again.",
    },
    youAreHere: "You're here",
    theyAreHere: (name: string) => `${name} is here`,
    notHereYet: (name: string) => `${name} isn't here yet`,
    seesYou: (name: string) =>
      `${name} can see that you're here. We'll show you when ${name} arrives.`,
    bothHere: "You're both here",
    willDo: "Will do",
  },
  /** Behind the "+" in a chat. */
  badges: {
    title: (name: string) => `What was ${name} like?`,
    hint: "Pick up to three. A badge shows once three dates have picked it, and nobody learns who did.",
    done: "Done",
    yours: "Your badges",
    yoursHint:
      "Your dates picked these. Others see up to three on your profile. Tap one to hide it.",
    allHidden: "All hidden",
    /** Without a gender, because nobody knows whom it is about. */
    names: {
      funny: "Funny",
      sexy: "Sexy",
      kind: "Kind",
      smart: "Smart",
      listener: "Good listener",
      stories: "Great stories",
      onTime: "On time",
      likePhotos: "True to photos",
    },
  },
  addMenu: {
    open: "Add something",
    title: "Add to the chat",
    date: "Ask for a date",
    yourDate: "Your date",
    cancel: "Not now",
  },
  /** Voice messages and round videos in a chat. */
  /** For people who can't see the ticks of a message. */
  receipts: { sent: "Sent", arrived: "Delivered", read: "Read" },
  /** Above the first message of a day. */
  sentDay: { today: "Today", yesterday: "Yesterday" },
  clips: {
    record: { voice: "Record a voice message", circle: "Film a round video" },
    changeTo: { voice: "Change to voice messages", circle: "Change to round videos" },
    hold: { voice: "Hold to record your voice", circle: "Hold to film, tap for voice" },
    slide: "Slide to cancel",
    cancel: "Delete the recording",
    tooShort: { voice: "Hold the button while you talk", circle: "Hold the button while you film" },
    notAllowed: {
      voice: "Allow the microphone in your phone's settings",
      circle: "Allow the camera and the microphone in your phone's settings",
    },
    broken: {
      voice: "The microphone doesn't work right now. Try again.",
      circle: "The camera doesn't work right now. Try again.",
    },
    yours: { voice: "Your voice message", circle: "Your round video" },
    theirs: { voice: "A voice message", circle: "A round video" },
    all: "Read all",
    less: "Show less",
    checking: "This video is being checked",
    refused: "This video can't be on Tact",
    problems: {
      unreadable: "This recording didn't work. Make another one.",
      tooSmall: "This recording didn't work. Make another one.",
      tooManyToday: "That's a lot for one day. Try again tomorrow.",
      refused: "It looks like it shows sex or nudity. We don't show either.",
      notNow: "This can't go out right now.",
      gone: "This chat is over.",
      unreachable: "Not sent.",
    },
  },
  /** The texts themselves are in `src/legal`. Sign-in links to them. */
  legal: {
    terms: "Terms",
    privacy: "Privacy policy",
    save: "Save or share",
    onlyPolishAndEnglish: "This text is in Polish and English.",
    licenses: "Licenses",
    licensesText:
      "Tact is built with work that others share for free. Thank you. The licenses are in the words of their authors.",
  },
  settings: {
    title: "Settings",
    signOut: "Sign out",
    signOutText: "Your profile and chats stay as they are",
  },
  reports: {
    title: "Error reports",
    on: "On",
    off: "Off",
    question: "Send error reports?",
    text: "When something in the app fails, it can tell us what went wrong and where in the app, with the version of the app and of your phone's system. Never who you are or what you wrote. We delete it after 90 days. You can change this in Settings.",
    send: "Send",
    dontSend: "Don't send",
  },
  face: {
    title: "Everyone you talk to has done this",
    why: "A short face check, live on camera. No passport needed.",
    againTitle: "One more face check",
    againWhy:
      "A moderator needs to see that you are a real person. Until you pass, nobody sees you and your chats are closed.",
    againMore: "We ask for this when something about an account raises doubts, such as a report.",
    mistake: "Is this a mistake?",
    askModerator: "Ask another moderator",
    lookingAgain: "We are looking at it again. You can also just do the check.",
    privacy: "The scan stays on your phone.",
    shows: "It shows someone is there, not who they are. If a profile feels wrong, report it.",
    start: "Start the check",
    later: "Later, let me look around",
    fit: { title: "Fit your face in the circle", hint: "Find some light and take off sunglasses." },
    ready: "I'm ready",
    closer: { title: "A little closer", hint: "Fill the dotted oval with your face." },
    further: {
      title: "A little further back",
      hint: "Your face should just fill the dotted oval.",
    },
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
        hint: "It may be too dark. Turn on “Light” or face a window, and keep your whole face in the circle.",
      },
      tooClose: {
        title: "You were a little too close",
        hint: "Hold the phone further away, so your whole face fits in the circle.",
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
    expired: { title: "That took too long", hint: "Please do the check once more." },
    done: { title: "All done", hint: "You passed the face check." },
    /** The line in the settings, about the check. */
    setting: "Face check",
    startShort: "Start check",
    notDone: "Not done yet, tap to start",
    neededAgain: "We need a new one. Nobody sees you until you pass.",
    passed: (date: string) => `Passed on ${date}`,
    passedToday: "Passed today",
    /** Instead of a chat, while there is no passed check. */
    closed: { title: "This chat is closed for now", hint: "Pass the face check to open it again." },
    scanStayed: "The scan never left your phone",
    onlyResult: "The scan stays on your phone. We only learn if you passed.",
  },
  /** Comparing the photos on a profile with the face, on the phone. */
  compare: {
    offer: {
      first: {
        title: "Show that it's you",
        text: "Your phone can compare your photos with your face. If they match, people see a small mark on your profile. It's up to you.",
        more: "Tell me more",
      },
      /** For a photo that came after the last comparison. */
      new: {
        title: "Compare the new photo too?",
        text: "Your phone checks whether it shows you, like the others.",
        more: "Compare",
      },
      later: "Not now",
    },
    title: "Compare your photos with your face?",
    agree: "I agree",
    decline: "No, thanks",
    next: "Next, a short look into the camera, as in the face check.",
    working: "One moment",
    which: {
      title: "Which one is you?",
      text: (photo: number) =>
        `We found several faces in photo ${photo}. We only look at the face you tap.`,
      face: (face: number) => `This is me: face ${face}`,
      skip: "Skip this photo",
    },
    troubles: {
      notLoaded: {
        title: "Your photos didn't load",
        hint: "Check your internet, then try again.",
      },
      notSeen: {
        title: "We couldn't see you well",
        hint: "Find some light and look into the camera once more.",
      },
      notSaved: { title: "Almost done", hint: "We couldn't save which photos match." },
      expired: { title: "That took too long", hint: "Please look into the camera once more." },
    },
    result: {
      nothing: "No match this time",
      seen: "Others see a small mark",
      noFace: (photo: number) => `Your phone saw no face in photo ${photo}`,
      noMatch: (photo: number) => `Your phone couldn't match photo ${photo}`,
      tip: "A photo that shows your face helps people trust your profile. Your phone can be wrong, and you can keep the photo as it is.",
      keep: "Keep it",
      another: "Pick another",
    },
    /** For screen readers, on the photos. */
    matches: "Same face",
    unmatched: "No match",
    mark: {
      title: (count: number) =>
        oneToThree(count, "One photo matches", "Two photos match", "Three photos match"),
      text: (count: number) =>
        `${oneToThree(count, "One photo on this profile shows", "Two photos on this profile show", "Three photos on this profile show")} the same face as in the face check. Their phone compared them.`,
      care: "A phone can be wrong, so still take care when you meet. And if someone has no mark, that means nothing: comparing photos is up to each person.",
    },
    setting: {
      title: "Your photos and your face",
      none: "Not compared",
      nothing: "No photo matches at the moment, so others see no mark.",
      comparedOn: (day: string, count: number) =>
        `Compared on your phone on ${day}. ${oneToThree(count, "One photo matches", "Two photos match", "Three photos match")}, so others see a small mark.`,
      lost: "If you change a photo, its match goes. Compare again to get it back.",
      start: "Compare my photos",
      stop: "Stop and remove the mark",
    },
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
      `Your profile is hidden, and your feed and chats have stopped. If you don't agree again by ${day}, we delete your answers about your sex, who you want to meet and what attracts you.`,
    answersDeleted:
      "Your profile is hidden, and your feed and chats have stopped. We deleted your answers about your sex, who you want to meet and what attracts you, so we'll ask you again.",
    agree: "I agree again",
    answer: "Answer again",
  },
  /** Instead of the app, until someone has answered to the new words of the consent. */
  newConsent: {
    title: "We changed what you agreed to",
    text: "New: what you're hoping for, what attracts you, whether you answer in chats and whether you come to dates help choose whom you see first and who sees you first. If you don't agree, your profile is hidden until you do.",
    agree: "I agree",
    decline: "I don't agree",
  },
  /** Shown instead of the feed and chats after withdrawing the consent. */
  hidden: {
    title: "Your profile is hidden",
    text: "You withdrew your consent to matching. Your feed and chats stop until you agree again.",
    action: "See what I agreed to",
  },
  deleting: {
    title: "Delete my account",
    short: "Your profile, photos and chats disappear",
    question: "Delete your account?",
    text: "Your profile and chats disappear right away, also for the people you chat with. We keep a locked copy of your profile and login for 90 days, and of ended chats for 90 days after they ended. We open it only for a report or when the law requires it. You can't open a new account with the same login for 30 days.",
    diamonds: "Diamonds you have left are gone too.",
    apple:
      "To take Tact off your Apple account too, look for “Sign in with Apple” in your Apple settings.",
    keep: "Keep my account",
    action: "Delete for good",
    /** The second question, after `question`. */
    sure: "Are you really sure?",
    sureText: (diamonds: boolean) =>
      `Your profile, photos${diamonds ? ", chats and diamonds" : " and chats"} will be gone the moment you delete. You can't get them back.`,
    /** Stands instead of `action` until it can be pressed. It must not sound like it happens by itself. */
    blocked: (seconds: number) => `You can delete in ${seconds} s`,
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
    others: "Sign out other phones",
    askOthers: "Sign out your other phones?",
    othersText: "Whoever uses your account there has to sign in again. You stay signed in here.",
    othersOut: "Your other phones are signed out.",
  },
}

export type Texts = typeof en
