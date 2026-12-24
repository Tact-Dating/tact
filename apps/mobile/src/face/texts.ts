import type { Failure, Move } from "./moves.ts"

/** Every word of the face check, in one place for the translations. */
export const texts = {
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
    notAlone: {
      title: "There's someone with you",
      hint: "Only your face can be in the circle.",
    },
    noMove: {
      title: "We missed that move",
      hint: "Move your head a little more, and come back to the middle after each move.",
    },
  } satisfies Record<Failure, { title: string; hint: string }>,
  again: "Try again",

  noCamera: {
    title: "Tact can't use your camera",
    hint: "Allow the camera in your phone's settings, then come back.",
  },
  openSettings: "Open settings",
  brokenCamera: {
    title: "The camera didn't start",
    hint: "Close other apps that use it, then try again.",
  },

  saving: { title: "One moment", hint: " " },
  notSaved: {
    title: "You did it",
    hint: "But we couldn't save it. You don't have to repeat the check.",
  },
  done: { title: "All done", hint: "You passed the face check." },
  goOn: "Continue",

  setting: "Face check",
  startShort: "Start check",
  notDone: "Not done yet. Nobody sees you until you pass.",
  neededAgain: "We need a new one. Nobody sees you until you pass.",
  passed: (date: string) => `Passed on ${date}`,
  passedToday: "Passed today",

  closed: {
    title: "This chat is closed for now",
    hint: "Pass the face check to open it again.",
  },
}
