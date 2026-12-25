import { expect, test } from "vitest"
import { tryAgain } from "../src/tryAgain.ts"

test("sends a second time after a lost answer, and no third time", async () => {
  let sent = 0
  const answers = (lost: number) => () => {
    sent += 1
    return sent > lost ? Promise.resolve(sent) : Promise.reject(new Error("lost"))
  }
  expect(await tryAgain(answers(0))).toBe(1)
  sent = 0
  expect(await tryAgain(answers(1))).toBe(2)
  sent = 0
  await expect(tryAgain(answers(2))).rejects.toThrow("lost")
  expect(sent).toBe(2)
})
