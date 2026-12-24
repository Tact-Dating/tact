import type { Login, LoginKind } from "@tact/api"

/** One thing someone wants to change about how they sign in. */
export interface Change {
  readonly kind: LoginKind
  readonly what: "connect" | "disconnect" | "replace"
}

export const loginNames: Record<LoginKind, string> = {
  google: "Google",
  apple: "Apple",
  phone: "Phone",
}

/** The name inside a sentence. */
export const inWords = (kind: LoginKind) =>
  kind === "phone" ? "your phone number" : loginNames[kind]

/**
 * The login that confirms a change. If it can, it is one that stays, which also
 * shows that they can still get in with it.
 */
export const confirmingLogin = (logins: ReadonlyArray<Login>, change: Change) =>
  logins.find((login) => login.kind !== change.kind) ?? logins[0]

/** "Google and Phone", or "Google, Apple and Phone". */
export const listLogins = (logins: ReadonlyArray<Login>) =>
  logins
    .map((login) => loginNames[login.kind])
    .join(" and ")
    .replace(/ and (?=.* and )/, ", ")

export const questionFor = ({ kind, what }: Change) =>
  ({
    connect: `Connect ${inWords(kind)}?`,
    disconnect: `Disconnect ${inWords(kind)}?`,
    replace: "Change your number?",
  })[what]

export const doneText = ({ kind, what }: Change) => {
  if (what === "replace") return "Your number is changed."
  const name = kind === "phone" ? "Your phone number" : loginNames[kind]
  return `${name} is ${what}ed.`
}

export const explain = (change: Change, confirming: Login) => {
  const stays =
    change.what === "disconnect" ? `You can still sign in with ${inWords(confirming.kind)}. ` : ""
  return confirming.kind === "phone"
    ? `${stays}To confirm it's you, we send a code to ${confirming.label}.`
    : `${stays}First confirm it's you with ${loginNames[confirming.kind]}.`
}
