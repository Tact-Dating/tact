import type { Language } from "@tact/api"
import { assert, describe, it } from "vitest"
import { type Ears, listen, spokenBy } from "../src/speech/listen.ts"
import { oncePer, oneByOne } from "../src/speech/oncePer.ts"
import { textOf } from "../src/speech/phrases.ts"

/** A phone that notes what it was asked for. */
const phone = (finds: Language | null | "offline") => {
  const asked: string[] = []
  const ears: Ears = {
    findLanguage: async (languages) => {
      asked.push(`find ${languages}`)
      if (finds === "offline") throw new Error("No connection")
      return finds
    },
    writeWith: async (pack, language) => {
      asked.push(`${pack} ${language}`)
      return '[{"text":"Cześć!","start":0.5,"end":0.9},{"text":"Co","start":1,"end":1.2},{"text":"słychać?","start":1.2,"end":1.8}]'
    },
    writeAlone: async (language) => {
      asked.push(`alone ${language}`)
      return null
    },
  }
  return { asked, ears }
}

describe("a voice message", () => {
  it("is written down in the language that is spoken", async () => {
    const { asked, ears } = phone("pl")
    const phrases = await listen(ears, "en", ["en", "pl"])
    assert.deepStrictEqual(asked, ["find en,pl", "pl-cs-sk pl"])
    assert.deepStrictEqual(phrases, [
      { text: "Cześć!", from: 0.5, to: 0.9 },
      { text: "Co słychać?", from: 1, to: 1.8 },
    ])
    assert.strictEqual(textOf(phrases ?? []), "Cześć! Co słychać?")
  })

  it("is left to the phone in a language that the phone is better at", async () => {
    const { asked, ears } = phone("en")
    await listen(ears, "pl", ["en", "pl"])
    assert.deepStrictEqual(asked, ["find en,pl", "alone en"])
  })

  it("has no words when nobody speaks", async () => {
    const { asked, ears } = phone(null)
    assert.deepStrictEqual(await listen(ears, "uk", ["uk"]), [])
    assert.deepStrictEqual(asked, ["find uk"])
  })

  it("is left to the phone when our files can't be loaded", async () => {
    const { asked, ears } = phone("offline")
    await listen(ears, "uk", ["uk", "ru"])
    assert.deepStrictEqual(asked, ["find uk,ru", "alone uk"])
  })

  it("loads nothing for someone with one language that the phone does itself", async () => {
    const { asked, ears } = phone(null)
    await listen(ears, "en", ["de"])
    assert.deepStrictEqual(asked, ["alone de"])
  })

  it("finds out which one it is among languages that the phone does itself", async () => {
    const { asked, ears } = phone("de")
    await listen(ears, "en", ["en", "de"])
    assert.deepStrictEqual(asked, ["find en,de", "alone de"])
  })

  it("is in a language of the profile, also when the app has another", () => {
    assert.deepStrictEqual(spokenBy("en", ["ru", "fr", "uk"]), ["uk", "ru"])
  })

  it("is in the app's language when the profile has none of ours", () => {
    assert.deepStrictEqual(spokenBy("en", []), ["en"])
    assert.deepStrictEqual(spokenBy("en", ["fr"]), ["en"])
  })
})

describe("files", () => {
  it("are loaded once, however many ask, and again after a failure", async () => {
    let started = 0
    const load = oncePer(async (key: string) => {
      started++
      if (started === 1) throw new Error("No connection")
      return key
    })
    const both = await Promise.allSettled([load("pl"), load("pl")])
    assert.deepStrictEqual(
      both.map(({ status }) => status),
      ["rejected", "rejected"],
    )
    assert.strictEqual(started, 1)
    assert.strictEqual(await load("pl"), "pl")
  })

  it("are used one after the other, also after a failure", async () => {
    const next = oneByOne()
    const order: string[] = []
    const first = next(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      order.push("first")
      throw new Error("broken")
    })
    const second = next(async () => order.push("second"))
    await Promise.allSettled([first, second])
    assert.deepStrictEqual(order, ["first", "second"])
  })
})
