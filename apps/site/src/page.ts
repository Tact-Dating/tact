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
  icon: string
  picture: string
  /** Like `https://example.com`. Without it, nothing that needs a whole address is on the page. */
  address: string | undefined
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

export const page = (language: string, texts: Texts, made: Made) => {
  const up = language === FIRST ? "" : "../"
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
  <header>
    <a href="${up || "./"}${language === FIRST ? "" : folderOf(language)}">${draw("tact", "Tact")}</a>
    <nav aria-label="${texts.languages}">
      ${[...languages].map(
        ([other, { language: name }]) =>
          html`<a href="${`${up}${folderOf(other)}` || "./"}" lang="${other}" hreflang="${other}" aria-label="${name}"${language === other ? html` aria-current="page"` : html``}>${other.toUpperCase()}</a>`,
      )}
    </nav>
  </header>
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
<footer>${texts.adults}</footer>
</body>
</html>
`.text
}
