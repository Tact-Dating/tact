import { InviteCode } from "@tact/api"
import { Schema } from "effect"
import { storage } from "../storage.ts"

const KEY = "tact-invite"
const isCode = Schema.is(InviteCode)

/** The code someone gave before signing in, until the server has it. */
export const keptCode = () => {
  const code = storage.read(KEY)
  return isCode(code) ? code : null
}

export const keepCode = (code: InviteCode | null) =>
  code === null ? storage.remove(KEY) : storage.write(KEY, code)
