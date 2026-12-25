import { Effect, Redacted } from "effect"
import type { CopyFiles } from "../src/chat/CopyFiles.ts"

export const TEST_COPY_KEYS = Redacted.make(`1:${btoa("t".repeat(32))}`)

/** Stands for the bucket with the copies of ended chats. */
export const copyFilesInMemory = () => {
  const files = new Map<string, Uint8Array<ArrayBuffer>>()
  const state = { files, isDown: false }
  const unlessDown = <A>(work: () => A): Effect.Effect<A> =>
    Effect.suspend(() =>
      state.isDown ? Effect.die("The copies are out of reach") : Effect.sync(work),
    )
  const within = (folder: string) =>
    [...files.keys()].filter((name) => name.startsWith(folder)).sort()
  const service: CopyFiles["Service"] = {
    put: (name, bytes) => unlessDown(() => void files.set(name, new Uint8Array(bytes))),
    get: (name) => unlessDown(() => files.get(name) ?? null),
    list: (folder) => unlessDown(() => within(folder)),
    foldersIn: (folder) =>
      unlessDown(() => {
        const rest = within(folder).map((name) => name.slice(folder.length))
        const names = rest.filter((name) => name.includes("/"))
        return [...new Set(names.map((name) => `${folder}${name.split("/")[0]}/`))]
      }),
    removeAll: (folder) =>
      unlessDown(() => {
        for (const name of within(folder)) files.delete(name)
      }),
  }
  return Object.assign(state, { service })
}
