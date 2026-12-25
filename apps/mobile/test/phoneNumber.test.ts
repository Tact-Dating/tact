import { MessageId, UserId } from "@tact/api"
import { assert, describe, expect, it } from "vitest"
import { numberToAskAbout, phoneNumbersIn } from "../src/chat/phoneNumber.ts"
import { emptyThread, type Thread } from "../src/chat/thread.ts"

const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
const them = UserId.make("eu_user_a0000000-0000-4000-8000-000000000002")

const shownIn = (text: string) => phoneNumbersIn(text).map(({ shown }) => shown)

const id = (at: number) => MessageId.make(`00000000-0000-4000-8000-${String(at).padStart(12, "0")}`)
/** A message of the other person begins with ">". */
const talk = (...texts: ReadonlyArray<string>): Thread => ({
  ...emptyThread,
  me,
  messages: texts.map((text, at) => ({
    id: id(at),
    seq: at + 1,
    from: text.startsWith(">") ? them : me,
    text,
    photo: null,
    clip: null,
    sentAt: at,
  })),
})

describe("a phone number in a message", () => {
  it.each([
    ["Easier by phone? +48 512 345 678", "+48 512 345 678"],
    ["512345678", "512 345 678"],
    ["call me: 512-345-678!", "512 345 678"],
    ["(512) 345.678", "512 345 678"],
    ["0048 512 345 678", "+48 512 345 678"],
    ["48512345678", "+48 512 345 678"],
    ["https://wa.me/48512345678", "+48 512 345 678"],
    ["+380 50 123 45 67", "+380 50 123 4567"],
    ["380501234567", "+380 50 123 4567"],
    ["мій номер 050 123 45 67", "050 123 4567"],
    ["0151 23456789", "01512 3456789"],
    ["67 123 45 67", "067 123 4567"],
    ["(067)123-45-67", "067 123 4567"],
    ["06 12 34 56 78", "06 12 34 56 78"],
    ["07400 123456", "07400 123456"],
    ["51 23 45 678", "512 345 678"],
    ["512/345/678", "512 345 678"],
    ["512 - 345 - 678", "512 345 678"],
    ["mój nr to 512345678, pisz", "512 345 678"],
    ["8 912 345-67-89", "8 (912) 345-67-89"],
    ["+34 612 34 56 78", "+34 612 34 56 78"],
    ["5 1 2 3 4 5 6 7 8", "512 345 678"],
    ["5️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣8️⃣", "512 345 678"],
    ["I'm free after 7 512 345 678", "512 345 678"],
    ["19:40? 512 345 678", "512 345 678"],
    ["512 345 678 25.12.2026", "512 345 678"],
    ["512 345 678. The tickets are 20 zł", "512 345 678"],
  ])("is found in %s", (text, shown) => assert.deepStrictEqual(shownIn(text), [shown]))

  it.each([
    "5I2 345 678",
    "5l2 E45 67B",
    "512 З45 678",
    "5 I 2 3 4 5 6 7 8",
    "S12-34S-G7B",
    "5*1*2*3*4*5*6*7*8",
    "5 . 1 . 2 . 3 . 4 . 5 . 6 . 7 . 8",
    "512 and 345 and 678",
    "512, 345, 678",
    "5🙂1🙂2🙂3🙂4🙂5🙂6🙂7🙂8",
    "５１２ ３４５ ６７８",
    "٥١٢ ٣٤٥ ٦٧٨",
    "५१२ ३४५ ६७८",
    "⑤①② ③④⑤ ⑥⑦⑧",
    "𝟓𝟏𝟐 𝟑𝟒𝟓 𝟔𝟕𝟖",
    "5\u200b1\u200b2 345 678",
  ])("is found in disguise: %s", (text) => assert.deepStrictEqual(shownIn(text), ["512 345 678"]))

  it("is found with zeros that are letters", () => {
    assert.deepStrictEqual(shownIn("5OO 6O7 8O9"), ["500 607 809"])
    assert.deepStrictEqual(shownIn("500 OOO 809"), ["500 000 809"])
    assert.deepStrictEqual(shownIn("5оо 6о7 8о9"), ["500 607 809"])
    assert.deepStrictEqual(shownIn("+48 5O1 2O3 4O5"), ["+48 501 203 405"])
  })

  it.each([
    "five one two three four five six seven eight",
    "pięć jeden dwa trzy cztery pięć sześć siedem osiem",
    "piec jeden dwa trzy cztery piec szesc siedem osiem",
    "п'ять один два три чотири п’ять шість сім вісім",
    "пять один два три четыре пять шесть семь восемь",
    "fünf eins zwei drei vier fünf sechs sieben acht",
    "cinco uno dos tres cuatro cinco seis siete ocho",
    "512 three four five 678",
  ])("is found in words: %s", (text) => assert.deepStrictEqual(shownIn(text), ["512 345 678"]))

  it.each([
    "Saturday, 26.12.2026 at 19:40?",
    "2026-12-25 18:00-19:30",
    "25/12/2026 or 26/12/2026",
    "ul. Długa 12/34, 00-123 Warszawa",
    "Długa 50/12 00-123 Warszawa",
    "It costs 512 345 678 zł",
    "€500 600 700",
    "52.2296756, 21.0122287",
    "I was born in 1995, moved in 2014 and again in 2020",
    "one of two, three at most",
    "O 18 i 20 o 512 zł",
    "Spotkajmy się o 18 albo o 19, ul. Solec 81b",
    "Bus 507 o 18, 509 o 19 i 512 o 20",
    "3x10 squats, 3x12 lunges, 3x15 situps",
    "SOS! 100 zl",
    "At 10, 11, 12 or 13?",
    "60 1234 5678 9012 3456 7890 1234",
    "https://example.com/watch?v=512345678",
    "my_name512345678",
    "1000000",
    "112",
    "",
  ])("is not seen in %s", (text) => expect(shownIn(text)).toEqual([]))
})

describe("asking before a number is shared", () => {
  it("happens for a number in several messages", () => {
    assert.strictEqual(numberToAskAbout("678", talk("512", "345")), "512 345 678")
    assert.strictEqual(
      numberToAskAbout("678", talk("My number is 512", ">ok", "345")),
      "512 345 678",
    )
    assert.strictEqual(numberToAskAbout("seven eight", talk("+48 512", "345 6")), "+48 512 345 678")
    const waits = { id: id(9), text: "345", file: null, trouble: null }
    assert.strictEqual(numberToAskAbout("678", { ...talk("512"), pending: [waits] }), "512 345 678")
  })

  it("doesn't mix numbers that don't belong together", () => {
    assert.strictEqual(numberToAskAbout("678", talk("512", "ok", "345")), null)
    assert.strictEqual(numberToAskAbout("678", talk(">512", "345")), null)
    assert.strictEqual(numberToAskAbout("678 steps", talk("512", "345")), null)
    assert.strictEqual(numberToAskAbout("Sure!", talk("512", "345", "678")), null)
  })

  it("happens once for each number", () => {
    const before = talk("+48 512 345 678")
    assert.strictEqual(numberToAskAbout("So, 512345678", before), null)
    assert.strictEqual(numberToAskAbout("Or 512 345 679", before), "512 345 679")
    assert.strictEqual(numberToAskAbout("512 345 678?", talk("> 512 345 678")), null)
  })
})
