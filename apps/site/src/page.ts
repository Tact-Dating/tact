import { back, face, microphone, plus, portrait, shield, wordmark } from "./drawings.ts"
import { type Html, html } from "./html.ts"
import { FIRST, languages } from "./texts/all.ts"
import type { Texts } from "./texts/en.ts"

/** Where the page of a language is, as a folder. */
export const folderOf = (language: string) => (language === FIRST ? "" : `${language}/`)

export type Made = Readonly<{
  /** The names of the files, which change with what is in them. */
  styles: string
  script: string
  hands: string
  icon: string
  picture: string
  /** Like `https://example.com`. Without it, nothing that needs a whole address is on the page. */
  address: string | undefined
}>

const chat = ({ phone }: Texts, left: string, content: Html) => html`
  <div class="phone" aria-hidden="true"><div class="screen">
    <div class="top">${back}<span class="round">${portrait}</span><div><b>Ola</b><small>${left}</small></div>${shield}</div>
    <div class="talk">${content}</div>
    <div class="write">${plus}<span>${phone.message}</span><i>${microphone}</i></div>
  </div></div>`

const step = (title: string, text: string, phone: Html) => html`
  <li><h3>${title}</h3><p>${text}</p>${phone}</li>`

export const page = (language: string, texts: Texts, made: Made) => {
  const up = language === FIRST ? "" : "../"
  const { phone, moves } = texts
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
<meta name="theme-color" content="#5E1826">
<meta property="og:title" content="${texts.title}">
<meta property="og:description" content="${texts.description}">
<meta property="og:type" content="website">${elsewhere}
<link rel="icon" type="image/png" href="${up}${made.icon}">
<link rel="stylesheet" href="${up}${made.styles}">
<script type="module" src="${up}${made.script}"></script>
</head>
<body>
<header>
  <a href="${up || "./"}${language === FIRST ? "" : folderOf(language)}">${wordmark}</a>
  <nav aria-label="${texts.languages}">
    ${[...languages].map(
      ([other, { language: name }]) =>
        html`<a href="${`${up}${folderOf(other)}` || "./"}" lang="${other}" hreflang="${other}" aria-label="${name}"${language === other ? html` aria-current="page"` : html``}>${other.toUpperCase()}</a>`,
    )}
  </nav>
</header>
<main>
<section class="first">
  <div>
    <h1>${texts.title}</h1>
    <p>${texts.lead}</p>
    <p class="soon">${texts.soon}</p>
  </div>
  <img src="${up}${made.hands}" alt="" width="850" height="640">
</section>

<section class="steps">
  <h2>${texts.steps}</h2>
  <ol>
    ${step(
      texts.like,
      texts.likeText,
      chat(
        texts,
        phone.endsIn24,
        html`<em>${phone.both}</em><p>${phone.hello}</p><p>${phone.here}</p><p class="mine">${phone.which}</p><p>${phone.yesThat}</p>`,
      ),
    )}
    ${step(
      texts.ask,
      texts.askText,
      chat(
        texts,
        phone.endsIn19,
        html`<p class="mine">${phone.which}</p><p>${phone.yesThat}</p><div class="date"><small>${phone.asks}</small><strong>${phone.idea}</strong><span>${phone.when}<br>${phone.where}</span><div><i>${phone.no}</i><i class="main">${phone.yes}</i></div></div>`,
      ),
    )}
    ${step(
      texts.still,
      texts.stillText,
      html`<div class="phone" aria-hidden="true"><div class="screen today"><b>11:00</b><strong>${phone.today}</strong><span>${phone.todayText}</span><i class="main">${phone.coming}</i><i class="link">${phone.notComing}</i></div></div>`,
    )}
  </ol>
</section>

<section class="check">
  <div>
    <h2>${texts.face}</h2>
    <p>${texts.faceText}</p>
    <p>${texts.faceLimits}</p>
    <p>${texts.signIn}</p>
  </div>
  <figure aria-hidden="true">
    ${face}
    <figcaption data-up="${moves.up}" data-blink="${moves.blink}" data-smile="${moves.smile}" data-done="${moves.done}">${moves.left}</figcaption>
  </figure>
</section>

<section class="out">
  <h2>${texts.out}</h2>
  <dl>
    <div><dt>${texts.goodbye}</dt><dd>${texts.goodbyeText}<q>${texts.goodbyeLine}</q></dd></div>
    <div><dt>${texts.day}</dt><dd>${texts.dayText}</dd></div>
    <div><dt>${texts.block}</dt><dd>${texts.blockText}</dd></div>
  </dl>
</section>

<section class="last">
  <h2>${texts.warsaw}</h2>
  <p>${texts.warsawText}</p>
</section>
</main>
<footer>${texts.adults}</footer>
</body>
</html>
`.text
}
