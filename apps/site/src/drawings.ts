import { Html, html } from "./html.ts"

const icon = (d: string) =>
  html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${new Html(d)}"/></svg>`

export const back = icon("M15 5 8 12l7 7")
export const shield = icon("M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z")
export const plus = icon("M12 5v14M5 12h14")
export const microphone = icon(
  "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
)
export const check = icon("M5 12.5l5 5L19 7")
export const diamond = icon("M7 4h10l4 5-9 11L3 9zM3 9h18M9 9l3 11 3-11")
export const heart = icon(
  "M12 20C5 15 3 11.5 3 8.5 3 5.5 5.2 4 7.5 4 9.5 4 11 5 12 6.8 13 5 14.5 4 16.5 4 18.8 4 21 5.5 21 8.5 21 11.5 19 15 12 20z",
)
export const people = icon("M7 3h12v14H7zM7 7H4v14h12v-4")
export const chats = icon("M4 5h16v11h-9l-4 4v-4H4z")
export const person = icon("M12 4a4 4 0 1 0 .01 0zM4 21c1-6 15-6 16 0")
