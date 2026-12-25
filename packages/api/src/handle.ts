import { linksIn } from "./link.ts"
import { rulesOf, WORD_LISTS, type WordLists, type WordRules } from "./wordLists.ts"
import { oneOf, plain } from "./words.ts"

const LINKS = [
  { app: "Telegram", link: /\b(?:t|telegram)\.me\/(?:s\/)?@?([\w.]{3,})/i },
  {
    app: "Instagram",
    link: /\b(?:instagram\.com|instagr\.am)\/(?!(?:p|reel|reels|tv|explore|stories)\/)([\w.]{3,})/i,
  },
  { app: "Messenger", link: /\bm\.me\/([\w.]{3,})/i },
  {
    app: "Facebook",
    link: /\b(?:facebook|fb)\.com\/(?!(?:events|watch|groups|share|marketplace|photo|reel)\b)([\w.]{3,})/i,
  },
  { app: "Snapchat", link: /\bsnapchat\.com\/add\/([\w.-]{3,})/i },
  { app: "TikTok", link: /\btiktok\.com\/@([\w.]{2,})(?!\S*\/video)/i },
  { app: "Threads", link: /\bthreads\.(?:net|com)\/@([\w.]{2,})(?!\S*\/post)/i },
  { app: "VK", link: /\bvk\.com\/([\w.]{3,})/i },
] as const

export interface Handle {
  /** Null when nothing says which app it is for. */
  readonly app: string | null
  /** As it was written. */
  readonly shown: string
}

/** Not the second half of an email address. */
const WITH_AT = /(?<![\p{L}\p{N}._%+-])@([a-z][\w.]{1,28}[a-z0-9_])/iu
const LATIN = /^[a-z][\w.]{2,28}[a-z0-9_]$/i

/** "iphone15" and the like are not somebody's name. */
const THINGS = /^(?:iphone|ipad|pixel|galaxy|android|ios|covid|windows|playstation|xbox|ps|mp|h)\d/i

/** A word that nobody writes in a sentence: "anna_k", "anna.kow", "annak91". */
const looksLikeOne = (word: string) => {
  if (!LATIN.test(word) || THINGS.test(word)) return false
  if (/[a-z0-9]_+[a-z0-9]/i.test(word)) return true
  if (/^[a-z]{2,}\.[a-z][\w.]{2,}$/i.test(word)) return true
  return /[a-z]{3,}.*\d|[a-z]\d+[a-z]/i.test(word)
}

/** People ask for it, or say whose it is. */
const isOwn = oneOf("my mine mój moj moja moje mojego mein meine mi мой моя моё мій моє мене меня")
const isBetween = oneOf("is its it's to jest это це ist es name nick nickname handle user username")

/** Splits a text so that names with dots and underscores stay whole. */
const partsOf = (text: string) =>
  text
    .normalize("NFKC")
    .split(/[^\p{L}\p{M}\p{N}_.'’]+/u)
    .map((part) => part.replace(/^[.'’]+|[.'’]+$/g, ""))
    .filter(Boolean)

const appNamed = (text: string, { apps }: WordRules) => {
  const parts = partsOf(text).map(plain)
  // "Whats app" is one word for whoever writes it.
  if (/\bwhat'?s\s?app\b/i.test(text)) return "WhatsApp"
  return apps.find(({ isName }) => parts.some((part) => isName(part)))?.app ?? null
}

/** The last word, when all before it only says that it is the name: "My insta is annakow". */
const said = (text: string, { apps, notAName }: WordRules) => {
  const isAnApp = (part: string) => apps.some(({ isName }) => isName(plain(part)))
  const parts = partsOf(text)
  const last = parts.at(-1)
  const rest = parts.slice(0, -1)
  if (last === undefined || !LATIN.test(last) || notAName(plain(last)) || isAnApp(last)) return null
  if (rest.length === 0 || !rest.some(isAnApp)) return null
  if (rest.every((part) => isAnApp(part) || isOwn(plain(part)) || isBetween(plain(part))))
    return last
  // "Add me on insta: annakow". The other alphabet does the same as the colon.
  if (new RegExp(`[:=—–]\\s*${last.replaceAll(".", "\\.")}\\W*$`).test(text)) return last
  return /\p{Script=Cyrillic}/u.test(rest.at(-1) ?? "") ? last : null
}

/** So many messages can be between the question and the answer. */
const RECENT = 4

/**
 * A name in another app that this text gives away. `before` are the last messages, and only say
 * which app it is about, and whether someone asked for it.
 */
export const handleIn = (
  text: string,
  before: ReadonlyArray<{ readonly text: string; readonly mine: boolean }> = [],
  lists: WordLists = WORD_LISTS,
): Handle | null => {
  const rules = rulesOf(lists)
  for (const { app, link } of LINKS) {
    const name = text.match(link)?.[1]
    if (name !== undefined) return { app, shown: `@${name}` }
  }
  const here = appNamed(text, rules)
  const recent = before.slice(-RECENT).reverse()
  const app =
    here ??
    recent.map((message) => appNamed(message.text, rules)).find((name) => name !== null) ??
    null
  const withAt = text.normalize("NFKC").match(WITH_AT)?.[1]
  if (withAt !== undefined) return { app, shown: `@${withAt}` }

  const withoutLinks = linksIn(text)
    .reduce((rest, link) => rest.replace(link.text, " "), text)
    .replace(/\S+\/\S*|\S+@\S+/g, " ")
  const parts = partsOf(withoutLinks)
  const sure = parts.find(looksLikeOne)
  // Without an app, only an underscore makes it clear.
  if (sure !== undefined && (app !== null || sure.includes("_"))) return { app, shown: sure }
  if (here !== null) {
    const name = said(withoutLinks, rules)
    return name === null ? null : { app, shown: name }
  }
  // "What's your insta?" "annakow"
  const asked = recent.find(({ mine }) => !mine)
  const [only = ""] = parts
  const answers = parts.length === 1 && LATIN.test(only) && !rules.notAName(plain(only))
  if (!answers || asked === undefined || !asked.text.includes("?")) return null
  const askedFor = appNamed(asked.text, rules)
  return askedFor === null ? null : { app: askedFor, shown: only }
}
