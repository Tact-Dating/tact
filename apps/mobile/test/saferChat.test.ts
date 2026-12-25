import { handleIn, linksIn, MessageId, UserId, WORD_LISTS, WordLists, withLinks } from "@tact/api"
import { Schema } from "effect"
import { assert, describe, expect, it } from "vitest"
import { contactIn, contactToAskAbout, handleToAskAbout } from "../src/chat/contact.ts"
import { asksForMoney } from "../src/chat/money.ts"
import { emptyThread } from "../src/chat/thread.ts"

const theirs = (text: string) => ({ text, mine: false })
const found = (text: string, ...before: ReadonlyArray<string>) => {
  const handle = handleIn(text, before.map(theirs))
  return handle && `${handle.app}: ${handle.shown}`
}

describe("a name in another app", () => {
  it.each([
    ["Let's move to Telegram? I'm @old_bridges", "Telegram: @old_bridges"],
    ["@anna.kow", "null: @anna.kow"],
    ["https://t.me/annakow", "Telegram: @annakow"],
    ["instagram.com/anna.kow?igsh=1", "Instagram: @anna.kow"],
    ["my insta is annakowalska", "Instagram: annakowalska"],
    ["insta: annakow", "Instagram: annakow"],
    ["Mój insta to annakow", "Instagram: annakow"],
    ["Napisz na tg annak91", "Telegram: annak91"],
    ["add me on snap: annakow", "Snapchat: annakow"],
    ["мій телеграм annakow", "Telegram: annakow"],
    ["пиши в телегу annakow", "Telegram: annakow"],
    ["Mein Insta: annakow", "Instagram: annakow"],
    ["mi insta es annakow", "Instagram: annakow"],
    ["find me as anna_k", "null: anna_k"],
    ["whats app anna_k", "WhatsApp: anna_k"],
  ])("is found in %s", (text, handle) => assert.strictEqual(found(text), handle))

  it("is found in an answer", () => {
    assert.strictEqual(found("annakow", "What's your insta?"), "Instagram: annakow")
    assert.strictEqual(found("annakow", "Masz telegrama?"), "Telegram: annakow")
    assert.strictEqual(found("annak91", "Do you use Instagram", "ok"), "Instagram: annak91")
    assert.strictEqual(found("@annakow", "А телеграм є?"), "Telegram: @annakow")
  })

  it.each([
    "Let's move to Telegram?",
    "I don't have insta",
    "my insta is private",
    "I love insta stories",
    "I saw it on instagram yesterday",
    "Write me at anna@gmail.com",
    "See you @ 7",
    "Party @ home",
    "I have an iphone15",
    "That was a good signal",
    "Cafe at 7pm, 2nd floor",
    "instagram.com/p/Cxyz123",
    "ok...sure",
    "Мені подобається телеграм",
    "Yes",
  ])("is not seen in %s", (text) => assert.strictEqual(found(text), null))

  it("is not every answer", () => {
    for (const text of ["Sure", "nope", "Later!", "Tak", "нет", "I do"]) {
      assert.strictEqual(found(text, "What's your insta?"), null, text)
    }
    assert.strictEqual(found("Bridges", "What do you like?"), null)
    assert.strictEqual(found("Look: www.most.pl and allegro.pl", "Do you have insta?"), null)
  })

  it("is asked about once", () => {
    const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
    const id = MessageId.make("00000000-0000-4000-8000-000000000001")
    const sent = { id, text: "I'm @annakow", file: null, trouble: null }
    const thread = { ...emptyThread, me, pending: [sent] }
    assert.strictEqual(handleToAskAbout("telegram @AnnaKow", thread), null)
    assert.strictEqual(handleToAskAbout("telegram @anna_k", thread)?.shown, "@anna_k")
  })
})

describe("a contact", () => {
  it("is the phone number first", () => {
    assert.strictEqual(contactIn("tg @annakow or +48 512 345 678")?.kind, "number")
    assert.strictEqual(contactIn("https://wa.me/48512345678")?.kind, "number")
    assert.strictEqual(contactIn("tg @annakow")?.kind, "handle")
    assert.isNull(contactToAskAbout("See you there", emptyThread))
  })
})

describe("a link", () => {
  it.each([
    ["Look: https://bridge-walks.example/warsaw.", "bridge-walks.example", "/warsaw"],
    ["bridge-walks.com", "bridge-walks.com", ""],
    ["www.most.pl/a?b=1", "www.most.pl", "/a?b=1"],
    ["t.me/annakow", "t.me", "/annakow"],
    ["(see allegro.pl)", "allegro.pl", ""],
    ["https://google.com@evil.example/login", "evil.example", "/login"],
    ["http://1.2.3.4:80/x", "1.2.3.4:80", "/x"],
    ["мост.укр", "мост.укр", ""],
    ["HTTPS://EVIL.example", "evil.example", ""],
    ["bit.ly/abc!", "bit.ly", "/abc"],
  ])("is found in %s", (text, host, rest) => {
    const [link] = linksIn(text)
    assert.deepStrictEqual([link?.host, link?.rest], [host, rest])
  })

  it.each([
    "ok.to be honest",
    "Dobrze.to do jutra",
    "At 19.30 or 20.00",
    "Hm...no",
    "anna@gmail.com",
    "e.g. this",
    "Really?No.",
    "a/b",
  ])("is not seen in %s", (text) => expect(linksIn(text)).toEqual([]))

  it("tells when it imitates another one", () => {
    assert.isTrue(linksIn("https://аllegro.pl")[0]?.imitates)
    assert.isFalse(linksIn("https://allegro.pl")[0]?.imitates)
    assert.isTrue(linksIn("https://сосо.com")[0]?.imitates)
    assert.isFalse(linksIn("https://мост.pl")[0]?.imitates)
  })

  it("leaves the words around it", () => {
    const pieces = withLinks("See a.com, then b.com!")
    assert.deepStrictEqual(
      pieces.map((piece) => (typeof piece === "string" ? piece : `<${piece.url}>`)),
      ["See ", "<https://a.com>", ", then ", "<https://b.com>", "!"],
    )
  })
})

describe("newer lists from the server", () => {
  const newer: WordLists = {
    ...WORD_LISTS,
    apps: [...WORD_LISTS.apps, { app: "Pigeon", names: "pigeon* голуб*" }],
    money: `${WORD_LISTS.money} pebbles`,
    asksForMoney: ["ticket code"],
  }
  it("change what is found", () => {
    assert.isNull(contactIn("my pigeon is annakow"))
    assert.deepStrictEqual(contactIn("my pigeon is annakow", newer), {
      kind: "handle",
      app: "Pigeon",
      shown: "annakow",
    })
    assert.isFalse(asksForMoney("Send me some pebbles"))
    assert.isTrue(asksForMoney("Send me some pebbles", newer))
    assert.isTrue(asksForMoney("What is the ticket code?", newer))
  })

  it("can't match everything by a slip", () => {
    const slip = { ...WORD_LISTS, money: "* a*", asksToGive: "*" }
    assert.isFalse(asksForMoney("A photo, please", slip))
  })

  it("survive the way to the phone", () => {
    const text = JSON.stringify({ ...newer, added: "later" })
    assert.deepStrictEqual(Schema.decodeUnknownSync(WordLists)(JSON.parse(text)), newer)
  })
})

describe("asking for money", () => {
  it.each([
    "Someone stole my wallet. Can you send me 300 zł by BLIK?",
    "could you lend me some money",
    "Buy me a steam card",
    "Podasz mi kod blik?",
    "Pożyczysz mi 200 zł? Oddam w piątek",
    "Możesz przelać? Potrzebuję pieniędzy",
    "Позич 500 грн до завтра",
    "Скинь на картку гроші",
    "Одолжи 1000 рублей",
    "Мне нужны деньги",
    "Kannst du mir 50€ leihen?",
    "Überweis mir bitte das Geld",
    "¿Me prestas 50 euros?",
    "Envíame dinero por bizum",
  ])("is found in %s", (text) => assert.isTrue(asksForMoney(text)))

  it.each([
    "Send me a photo",
    "The tickets are 40 zł each",
    "I'll pay, it's 30 zł",
    "Ich zahle die 20 Euro",
    "I work with money all day",
    "Zapłacę 50 zł i po sprawie",
    "Скинь фото",
    "Mándame una foto",
    "Do you like coffee?",
  ])("is not seen in %s", (text) => assert.isFalse(asksForMoney(text)))
})
