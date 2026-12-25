import { DIGIT_RUN, DIVIDED_DIGITS, undisguise, withDigits } from "./digits.ts"
import { handleIn } from "./handle.ts"
import { linksIn } from "./link.ts"
import { oneOf, wordsOf } from "./words.ts"

const CONTACT = [
  // Also an email address.
  /@\w/,
  /\b(gmail|hotmail|protonmail)\b/i,
  /\w\.me\b/,
  // "anna dot pl"
  /[\p{L}\d]\s*[([]?\b(dot|kropka|punkt|punto)\b[)\]]?\s*(com|net|org|pl)\b/iu,
  /(?<![\p{L}\d])(insta|ig|snap|tg|wa|of|инста|інста|тг|вк)\s*[:=]\s*\S/iu,
]

/** On a profile there is hardly another reason to name one of these. */
const isApp = oneOf(`
  instagram* snapchat* telegram* whatsapp* onlyfans tiktok* discord* viber*
  инстаграм* інстаграм* телеграм* вотсап* ватсап* вайбер* тикток* тікток* дискорд* діскорд*
`)

/** The shortest phone numbers of the countries around have as many digits. */
const MIN_DIGITS = 9
const YEARS = /^(?:(?:19|20)\d{2}\D*)+$/

const isLong = (digits: string) =>
  digits.replace(/\D/g, "").length >= MIN_DIGITS && !YEARS.test(digits)

/** Any long number, also one that no country has. */
const hasNumber = (text: string) => {
  const typed = withDigits(text)
  return [typed, undisguise(typed)].some((each) =>
    [DIGIT_RUN, DIVIDED_DIGITS].some((pattern) =>
      [...each.matchAll(pattern)].some(([run]) => isLong(run)),
    ),
  )
}

/**
 * Whether a text on a profile leads people out of Tact: a phone number, a link, or a name in
 * another app. Chats only ask about these, or warn.
 */
export const hidesContact = (text: string) =>
  CONTACT.some((pattern) => pattern.test(text)) ||
  wordsOf(text).some(isApp) ||
  linksIn(text).length > 0 ||
  hasNumber(text) ||
  [text, ...text.split(/[\n,;!?|•]|\.\s/)].some((part) => handleIn(part) !== null)
