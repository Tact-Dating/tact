import type { Login, LoginKind } from "@tact/api"
import type { Texts } from "../texts/languages.ts"
import { providerNames } from "../texts/providerNames.ts"

/** One thing someone wants to change about how they sign in. */
export interface Change {
  readonly kind: LoginKind
  readonly what: "connect" | "disconnect" | "replace"
}

export const loginName = (kind: LoginKind, texts: Texts) =>
  kind === "phone" ? texts.logins.phone : providerNames[kind]

/**
 * The login that confirms a change. If it can, it is one that stays, which also
 * shows that they can still get in with it.
 */
export const confirmingLogin = (logins: ReadonlyArray<Login>, change: Change) =>
  logins.find((login) => login.kind !== change.kind) ?? logins[0]

/** "Google and Phone", or "Google, Apple and Phone". */
export const listLogins = (logins: ReadonlyArray<Login>, texts: Texts) => {
  const names = logins.map((login) => loginName(login.kind, texts))
  const last = names.pop() ?? ""
  return names.length === 0 ? last : `${names.join(", ")} ${texts.logins.listAnd} ${last}`
}

export const questionFor = ({ kind, what }: Change, { logins }: Texts) =>
  ({
    connect: logins.askConnect(kind),
    disconnect: logins.askDisconnect(kind),
    replace: logins.askReplace,
  })[what]

export const doneText = ({ kind, what }: Change, { logins }: Texts) =>
  ({
    connect: logins.connected(kind),
    disconnect: logins.disconnected(kind),
    replace: logins.replaced,
  })[what]

export const explain = (change: Change, confirming: Login, { logins }: Texts) => {
  const confirm =
    confirming.kind === "phone"
      ? logins.confirmByCode(confirming.label?.replaceAll(" ", "\u00a0") ?? logins.yourPhone)
      : logins.confirmFirst(confirming.kind)
  return change.what === "disconnect" ? `${logins.stillWith(confirming.kind)} ${confirm}` : confirm
}
