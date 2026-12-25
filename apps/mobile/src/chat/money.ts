import { rulesOf, WORD_LISTS, type WordLists, wordsOf } from "@tact/api"

const AMOUNT =
  /[€$£₴₽]\s?\d|\d[\d\s.,]*\s?(?:[€$£₴₽]|(?:zł|zl|pln|eur|euro|usd|gbp|uah|грн|руб|rub|usdt|k\s?zł)(?!\p{L}))/iu
/** Nobody needs one of these for a date. */
const ALWAYS = [
  /\b(?:blik|kod blik|kodu blik|blika|bliku?)\b.*\b(?:kod|code|podaj|podasz|daj|dasz|give)\b/,
  /\b(?:kod|kodu|code)\b.*\b(?:blik|blika|bliku)\b/,
  /\b(?:need|potrzebuje|brakuje mi|brauche|necesito)\b.{0,30}\b(?:money|cash|pieniedzy|kasy|geld|dinero)\b/,
  /(?:потрібні|потрібно|нужны|нужно|бракує|не хватает).{0,30}(?:гроші|грошей|деньги|денег)/,
]
/** Who pays for the date, or gives something back. */
const HARMLESS = [
  /\b(?:i|ill|i will|let me|can i) (?:can |will )?(?:pay|send|transfer)\b/,
  /\b(?:zaplace|przeleje|wysle ci|oddam ci|pozycze ci)\b/,
  /\bich (?:zahle|bezahle|uberweise|schicke)\b/,
  /\b(?:te pago|yo pago|te envio|te mando)\b/,
]

/** Whether a message seems to ask for money. It asks back, so it may be wrong now and then. */
export const asksForMoney = (text: string, lists: WordLists = WORD_LISTS) => {
  const { asksToGive, money } = rulesOf(lists)
  const words = wordsOf(text)
  const whole = words.join(" ")
  if (lists.asksForMoney.some((phrase) => ` ${whole} `.includes(` ${phrase} `))) return true
  if (ALWAYS.some((phrase) => phrase.test(whole))) return true
  if (HARMLESS.some((phrase) => phrase.test(whole))) return false
  return words.some(asksToGive) && (AMOUNT.test(text) || words.some(money))
}
