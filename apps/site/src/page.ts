import { APP_INVITATION } from "@tact/api"
import {
  back,
  chats,
  check,
  diamond,
  heart,
  microphone,
  people,
  person,
  plus,
  shield,
} from "./drawings.ts"
import { type Html, html } from "./html.ts"
import {
  LEGAL_LANGUAGES,
  type LegalLanguage,
  type LegalPage,
  legalLanguageOf,
  legalText,
} from "./legal.ts"
import { FIRST, languages } from "./texts/all.ts"
import type { Texts } from "./texts/en.ts"

/** Where the page of a language is, as a folder. */
export const folderOf = (language: string) => (language === FIRST ? "" : `${language}/`)

/** The files in `assets` that the pages show, without `.svg`. */
export const DRAWINGS = [
  "tact",
  "warsaw",
  "emma-river",
  "popcorn",
  "sunset",
  "you",
  "emma",
  "cups",
  "emma-cafe",
  "night",
] as const
export type Drawing = (typeof DRAWINGS)[number]

export type Made = Readonly<{
  /** The names of the files, which change with what is in them. */
  styles: string
  drawings: Readonly<Record<Drawing, string>>
  /** Reads the code of an invitation from the address. */
  script: string
  icon: string
  picture: string
  /** Like `https://example.com`. Without it, nothing that needs a whole address is on the page. */
  address: string | undefined
  /** Where the app is in the stores. Without them, the invitation only says that it comes. */
  stores: Readonly<{ iphone: string; android: string }> | undefined
}>

/** An own picture, from `assets`. It is decoration, unless `alt` says what it shows. */
type Draw = (name: Drawing, alt?: string) => Html

const phone = (kind: string, content: Html) => html`
  <div class="phone" aria-hidden="true"><div class="screen ${kind}">${content}</div></div>`

const profile = ({ phone: say }: Texts, draw: Draw) =>
  phone(
    "profile",
    html`${draw("emma-river")}
    <div class="sheet"><strong>${say.prompt}</strong><div class="wants">${draw("popcorn")}<p><b>${say.longTerm}</b>${say.away}</p></div><div class="likes"><i>${diamond}</i><i>${heart}</i></div></div>
    <div class="sheet tabs">${people}${chats}${person}</div>`,
  )

const match = ({ phone: say }: Texts, draw: Draw) =>
  phone(
    "match",
    html`${draw("sunset")}
    <div class="photos"><div class="torn">${draw("you")}</div><div class="torn">${draw("emma")}</div></div>
    <strong>${say.match}</strong><p>${say.together}</p>
    <p class="low">${say.aDay}</p><i class="main">${say.hello}</i><i class="link">${say.browse}</i>`,
  )

const chat = ({ phone: say }: Texts, draw: Draw) =>
  phone(
    "chat",
    html`<div class="top">${back}<span class="round">${draw("emma")}</span><p><strong>Emma</strong>${say.openUntil}</p>${shield}</div>
    <p class="said">${say.reply}</p>
    <div class="torn date">${draw("cups")}<div><b>${say.itsADate}</b><strong>${say.idea}</strong><p>${say.when}<br>${say.where}</p></div></div>
    <p class="note">${check}${say.stillOn}</p><p class="note">${check}${say.friend}</p>
    <div class="write">${plus}<span>${say.message}</span><i>${microphone}</i></div>`,
  )

const again = ({ phone: say }: Texts, draw: Draw) => {
  const answer = (title: string, text: string) =>
    html`<div class="torn"><b>${title}</b><p>${text}</p></div>`
  return phone(
    "again",
    html`${draw("emma-cafe")}
    <div class="sheet"><strong>${say.again}</strong><p>${say.same}</p><div class="answers">${answer(say.yes, say.yesText)}${answer(say.no, say.noText)}${answer(say.didNot, say.didNotText)}</div><i class="link">${say.feltWrong}</i></div>`,
  )
}

const step = (title: string, text: string, screen: Html) => html`
  <li><h3>${title}</h3><p>${text}</p>${screen}</li>`

/** Leads from the folder of a page to the first one. */
const upFrom = (folder: string) => "../".repeat(folder.split("/").length - 1)

/** The name and the languages. `at` is where a page is in the folder of its language. */
const header = (
  language: string,
  texts: Texts,
  at: string,
  draw: Draw,
  offered: ReadonlyArray<string> = [...languages.keys()],
) => {
  const up = upFrom(folderOf(language) + at)
  return html`
  <header>
    <a href="${`${up}${folderOf(language)}` || "./"}">${draw("tact", "Tact")}</a>
    <nav aria-label="${texts.languages}">
      ${[...languages]
        .filter(([other]) => offered.includes(other))
        .map(
          ([other, { language: name }]) =>
            html`<a href="${`${up}${folderOf(other)}${at}` || "./"}" lang="${other}" hreflang="${other}" aria-label="${name}"${language === other ? html` aria-current="page"` : html``}>${other.toUpperCase()}</a>`,
        )}
    </nav>
  </header>`
}

const footer = (language: string, texts: Texts, up: string) => {
  const legal = `${up}${folderOf(legalLanguageOf(language))}`
  return html`<footer>
  <p>${texts.adults}</p>
  <p><a href="${`${legal}privacy/`}">${texts.privacy}</a><a href="${`${legal}delete-account/`}">${texts.deleteAccount}</a></p>
</footer>`
}

/** The folder of the page behind invitations, in the one of each language. */
export const INVITATION = "i/"

/**
 * What someone sees who got an invitation. The code comes after the "#" of the address,
 * which browsers send to nobody, so the page is the same file for everyone.
 */
export const invitationPage = (language: string, texts: Texts, made: Made) => {
  const up = upFrom(folderOf(language) + INVITATION)
  const draw: Draw = (name, alt = "") => html`<img src="${up}${made.drawings[name]}" alt="${alt}">`
  return html`<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${texts.invited}</title>
<meta name="robots" content="noindex">
<meta name="description" content="${texts.invitedText}">
<meta name="theme-color" content="#E9A27E">
<meta property="og:title" content="${texts.invited}">
<meta property="og:description" content="${texts.invitedText}">
<meta property="og:type" content="website">${
    made.address
      ? html`
<meta property="og:image" content="${`${made.address}/${made.picture}`}">`
      : html``
  }
<link rel="icon" type="image/png" href="${up}${made.icon}">
<link rel="stylesheet" href="${up}${made.styles}">
<script src="${up}${made.script}" defer></script>
</head>
<body>
<div class="first invitation">
  ${draw("warsaw")}
  ${header(language, texts, INVITATION, draw)}
  <section>
    <h1>${texts.invited}</h1>
    <p>${texts.invitedText}</p>
    <div class="code torn" hidden>
      <span>${texts.yourCode}</span><strong></strong>
      <p>${made.stores ? texts.copies : texts.opens}</p>
      ${
        made.stores
          ? html`<a class="opens quiet" href="${APP_INVITATION}">${texts.open}</a>`
          : html`<button type="button" class="copies quiet" data-done="${texts.copied}">${texts.copy}</button>`
      }
    </div>
    <div class="stores">${
      made.stores
        ? html`<a class="copies" href="${made.stores.iphone}">${texts.iphone}</a><a class="copies" href="${made.stores.android}">${texts.android}</a>`
        : html`<a class="opens" href="${APP_INVITATION}" hidden>${texts.open}</a>`
    }</div>
    ${made.stores ? html`` : html`<div class="soon torn"><p>${texts.soon}</p><p>${texts.askAgain}</p></div>`}
  </section>
</div>
${footer(language, texts, up)}
</body>
</html>
`.text
}

export const page = (language: string, texts: Texts, made: Made) => {
  const up = upFrom(folderOf(language))
  const draw: Draw = (name, alt = "") => html`<img src="${up}${made.drawings[name]}" alt="${alt}">`
  const elsewhere = made.address
    ? html`
<link rel="canonical" href="${`${made.address}/${folderOf(language)}`}">
${[...languages.keys()].map((other) => html`<link rel="alternate" hreflang="${other}" href="${`${made.address}/${folderOf(other)}`}">`)}
<meta property="og:url" content="${`${made.address}/${folderOf(language)}`}">
<meta property="og:image" content="${`${made.address}/${made.picture}`}">`
    : html``

  return html`<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tact</title>
<meta name="description" content="${texts.description}">
<meta name="theme-color" content="#E9A27E">
<meta property="og:title" content="${texts.title} ${texts.title2}">
<meta property="og:description" content="${texts.description}">
<meta property="og:type" content="website">${elsewhere}
<link rel="icon" type="image/png" href="${up}${made.icon}">
<link rel="stylesheet" href="${up}${made.styles}">
</head>
<body>
<div class="first">
  ${draw("warsaw")}
  ${header(language, texts, "", draw)}
  <section>
    <h1>${texts.title} <br>${texts.title2}</h1>
    <p>${texts.lead}</p>
    <p class="soon torn">${texts.soon}</p>
  </section>
  ${profile(texts, draw)}
</div>
<main>
<section class="steps">
  <h2>${texts.steps}</h2>
  <ol>
    ${step(texts.like, texts.likeText, match(texts, draw))}
    ${step(texts.agree, texts.agreeText, chat(texts, draw))}
    ${step(texts.decide, texts.decideText, again(texts, draw))}
  </ol>
</section>

<section class="check">
  <div>
    <h2>${texts.face}</h2>
    <p>${texts.faceText}</p>
    <p>${texts.faceLimits}</p>
  </div>
  <div class="oval">${draw("you")}</div>
</section>

<section class="out">
  <div>
    <h2>${texts.out}</h2>
    <div class="torn">${draw("night")}</div>
  </div>
  <dl>
    <div><dt>${texts.goodbye}</dt><dd>${texts.goodbyeText}</dd></div>
    <div><dt>${texts.day}</dt><dd>${texts.dayText}</dd></div>
    <div><dt>${texts.block}</dt><dd>${texts.blockText}</dd></div>
  </dl>
</section>

<section class="last">
  <h2>${texts.who}</h2>
  <p>${texts.whoText}</p>
</section>
</main>
${footer(language, texts, up)}
</body>
</html>
`.text
}

/** A text that the stores link to: the privacy policy, or how to delete an account. */
export const legalPage = (at: LegalPage, language: LegalLanguage, texts: Texts, made: Made) => {
  const up = upFrom(folderOf(language) + at)
  const draw: Draw = (name, alt = "") => html`<img src="${up}${made.drawings[name]}" alt="${alt}">`
  const { title, content } = legalText(at, language)
  return html`<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="theme-color" content="#FBF6EA">
<link rel="icon" type="image/png" href="${up}${made.icon}">
<link rel="stylesheet" href="${up}${made.styles}">
</head>
<body class="legal">
${header(language, texts, at, draw, LEGAL_LANGUAGES)}
<main>
${content}
</main>
${footer(language, texts, up)}
</body>
</html>
`.text
}
