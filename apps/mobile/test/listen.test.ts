import type { Language } from "@tact/api"
import { assert, describe, it } from "vitest"
import { type Ears, listen, spokenBy } from "../src/speech/listen.ts"
import { oncePer, oneByOne } from "../src/speech/oncePer.ts"
import { textOf } from "../src/speech/phrases.ts"

/** A phone that notes what it was asked for. */
const phone = (finds: Language | null | "offline", hasPacks = true) => {
  const asked: string[] = []
  const ears: Ears = {
    findLanguage: async (languages) => {
      asked.push(`find ${languages}`)
      if (finds === "offline") throw new Error("No connection")
      return finds
    },
    writeWith: async (pack, language) => {
      asked.push(`${pack} ${language}`)
      if (!hasPacks) throw new Error("No connection")
      return '[{"text":"Cześć!","start":0.5,"end":0.9},{"text":"Co","start":1,"end":1.2},{"text":"słychać?","start":1.2,"end":1.8}]'
    },
    writeAlone: async (languages) => {
      asked.push(`alone ${languages}`)
      return []
    },
  }
  return { asked, ears }
}

describe("a recording", () => {
  it("is written down in the language that is spoken", async () => {
    const { asked, ears } = phone("pl")
    const phrases = await listen(ears, ["en", "pl"])
    assert.deepStrictEqual(asked, ["find en,pl", "pl-cs-sk pl"])
    assert.deepStrictEqual(phrases, [
      { text: "Cześć!", from: 0.5, to: 0.9 },
      { text: "Co słychać?", from: 1, to: 1.8 },
    ])
    assert.strictEqual(textOf(phrases), "Cześć! Co słychać?")
  })

  it("is written down with TinyASR in each of our languages", async () => {
    for (const [language, pack] of [
      ["en", "en-ru-uk"],
      ["de", "fr-de"],
      ["es", "en-es-it-pt"],
    ] as const) {
      const { asked, ears } = phone(language)
      await listen(ears, [language])
      assert.deepStrictEqual(asked, [`find ${language}`, `${pack} ${language}`])
    }
  })

  it("has no words when nobody speaks", async () => {
    const { asked, ears } = phone(null)
    assert.deepStrictEqual(await listen(ears, ["uk"]), [])
    assert.deepStrictEqual(asked, ["find uk"])
  })

  it("is left to the phone when our files can't be loaded", async () => {
    const nothing = phone("offline")
    await listen(nothing.ears, ["uk", "ru"])
    assert.deepStrictEqual(nothing.asked, ["find uk,ru", "alone uk,ru"])
    const noPack = phone("ru", false)
    await listen(noPack.ears, ["uk", "ru"])
    assert.deepStrictEqual(noPack.asked, ["find uk,ru", "en-ru-uk ru", "alone ru"])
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
