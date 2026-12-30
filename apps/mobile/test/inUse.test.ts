import { assert, it } from "vitest"
import { makeInUse } from "../src/chat/inUse.ts"

it("deletes a file only after the last one has read it", () => {
  const deleted: string[] = []
  const files = makeInUse((uri) => deleted.push(uri))
  const first = files.use("a")
  const second = files.use("a")
  files.forget("a")
  files.forget("b")
  assert.deepStrictEqual(deleted, ["b"])
  first()
  assert.deepStrictEqual(deleted, ["b"])
  second()
  assert.deepStrictEqual(deleted, ["b", "a"])
})

it("keeps a file that nobody wanted to delete", () => {
  const deleted: string[] = []
  const files = makeInUse((uri) => deleted.push(uri))
  files.use("a")()
  assert.deepStrictEqual(deleted, [])
  files.forget("a")
  assert.deepStrictEqual(deleted, ["a"])
})
