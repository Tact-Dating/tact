import {
  Language,
  type Login,
  madeUpName,
  madeUpNames,
  makeState,
  nameIn,
  nameProblem,
} from "@tact/api"
import { assert, describe, it } from "vitest"
import {
  confirmingLogin,
  doneText,
  explain,
  listLogins,
  questionFor,
} from "../src/account/changes.ts"
import { readReturn, signInPage } from "../src/account/signInPage.ts"
import { en } from "../src/texts/en.ts"

const google: Login = { kind: "google", label: "p•••@gmail.com" }
const apple: Login = { kind: "apple", label: null }
const phone: Login = { kind: "phone", label: "+48 ••• ••• 123" }

describe("changing how you sign in", () => {
  it("confirms with a login that stays, if there is one", () => {
    assert.strictEqual(
      confirmingLogin([google, phone], { kind: "google", what: "disconnect" }),
      phone,
    )
    assert.strictEqual(confirmingLogin([phone], { kind: "phone", what: "replace" }), phone)
    assert.strictEqual(confirmingLogin([google], { kind: "apple", what: "connect" }), google)
  })

  it("says what happens", () => {
    const cut = { kind: "google", what: "disconnect" } as const
    assert.strictEqual(questionFor(cut, en), "Disconnect Google?")
    assert.strictEqual(
      explain(cut, phone, en),
      "You can still sign in with your phone number. To confirm it's you, we send a code to +48\u00a0•••\u00a0•••\u00a0123.",
    )
    assert.strictEqual(doneText(cut, en), "Google is disconnected.")
    assert.strictEqual(
      doneText({ kind: "phone", what: "connect" }, en),
      "Your phone number is connected.",
    )
    assert.strictEqual(listLogins([google, apple, phone], en), "Google, Apple and Phone")
    assert.strictEqual(listLogins([google, phone], en), "Google and Phone")
  })
})

describe("the page of Google or Apple", () => {
  const options = {
    page: undefined,
    clientId: "our-id",
    returnTo: "https://server/signin/return",
    nonce: "hashed",
    state: makeState("secret", "tact://signin"),
  }

  it("is asked for a token that only we can use, posted to our server", () => {
    const page = new URL(signInPage("google", options))
    assert.strictEqual(page.origin, "https://accounts.google.com")
    const asked = Object.fromEntries(page.searchParams)
    assert.deepInclude(asked, {
      client_id: "our-id",
      redirect_uri: "https://server/signin/return",
      response_mode: "form_post",
      response_type: "id_token",
      nonce: "hashed",
      state: "secret.tact://signin",
    })
    // Apple refuses to share the email without "code" and "form_post".
    assert.include(signInPage("apple", options), "response_type=code+id_token")
  })

  it("answers with a token, a cancel, or something to refuse", () => {
    const back = (answer: Record<string, string>) =>
      readReturn(`tact://signin#${new URLSearchParams(answer)}`, options.state)
    const { state } = options
    assert.strictEqual(back({ state, id_token: "a.b.c" }), "a.b.c")
    assert.strictEqual(back({ state, error: "access_denied" }), null)
    assert.throws(() => back({ state, error: "server_error" }))
    assert.throws(() => back({ state: "other.tact://signin", id_token: "a.b.c" }))
  })
})

describe("made-up names", () => {
  const all = madeUpNames()

  it("are allowed in every language", () => {
    assert.isAbove(all.length, 1000)
    for (const name of all.flatMap((each) => Object.values(each))) {
      assert.strictEqual(nameProblem(name), null, name)
    }
  })

  it("mean the same whatever language they were made in", () => {
    for (const each of all) {
      for (const from of Language.literals) {
        for (const to of Language.literals) {
          assert.strictEqual(nameIn(to, each[from]), each[to])
        }
      }
    }
  })

  it("follow the grammar", () => {
    const [ru, uk, pl, de, es] = (["ru", "uk", "pl", "de", "es"] as const).map((language) =>
      ["Summer Moon", "Distant Window", "Friday Cushion", "Quiet Key", "Sunday Apple"].map((name) =>
        nameIn(language, name),
      ),
    )
    assert.deepStrictEqual(ru, [
      "Летняя Луна",
      "Далёкое Окно",
      "Пятничная Подушка",
      "Тихий Ключ",
      "Воскресное Яблоко",
    ])
    assert.deepStrictEqual(uk, [
      "Літній Місяць",
      "Далеке Вікно",
      "П’ятнична Подушка",
      "Тихий Ключ",
      "Недільне Яблуко",
    ])
    assert.deepStrictEqual(pl, [
      "Letni Księżyc",
      "Dalekie Okno",
      "Piątkowa Poduszka",
      "Cichy Klucz",
      "Niedzielne Jabłko",
    ])
    assert.deepStrictEqual(de, [
      "Sommerlicher Mond",
      "Fernes Fenster",
      "Freitägliches Kissen",
      "Stiller Schlüssel",
      "Sonntäglicher Apfel",
    ])
    assert.deepStrictEqual(es, [
      "Luna de Verano",
      "Ventana Lejana",
      "Cojín del Viernes",
      "Llave Silenciosa",
      "Manzana de Domingo",
    ])
  })

  it("are never the same twice in a row", () => {
    let name = ""
    for (let n = 0; n < 5000; n++) {
      const next = madeUpName("en", name)
      assert.notStrictEqual(next, name)
      name = next
    }
  })

  it("leave names alone that people typed", () => {
    for (const name of ["Marek", "Friday", "friday cushion", ""]) {
      assert.strictEqual(nameIn("ru", name), name)
    }
  })
})
