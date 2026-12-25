import { oneOf, wordsOf } from "../words.ts"

/** Giving it to whoever writes: "send me", "wyślij mi", "позич". */
const asks = oneOf(`
  send lend borrow loan transfer pay wire venmo topup
  wyslij wyslesz przeslij przeslesz przelej przelejesz przelew pozycz pozyczysz pozyczyc pozyczka zaplac zaplacisz
  podeslij doladuj doladujesz wplac wplacisz
  надішли надішлеш скинь скинеш перекажи перекажеш позич позичиш позичити заплати заплатиш поповни переведи переведеш
  пришли пришлешь скинешь одолжи одолжишь одолжить займи займешь переведешь оплати оплатишь пополни вышли
  schick schicke schickst sende sendest leih leihe leihst leihen uberweis uberweise uberweist bezahl bezahlst zahlst
  envia enviame enviarme envias manda mandame mandarme mandas presta prestame prestarme prestas transfiere
  transfiereme transferirme paga pagame pagarme
`)
const money = oneOf(`
  money cash dollars euros euro bucks blik paypal revolut zelle bitcoin btc usdt crypto giftcard
  pieniadze pieniedzy kasa kase kasy hajs hajsu forsa forse zlotych zlote zlotowek stowe stowke
  гроші грошей гривень гривні злотих кошти крипту крипта карту картку блік
  деньги денег рублей гривен злотых евро євро доллары долларов доларів блик биткоин
  geld kohle krypto
  dinero pasta plata cripto criptomonedas bizum
`)
const AMOUNT =
  /[€$£₴₽]\s?\d|\d[\d\s.,]*\s?(?:[€$£₴₽]|(?:zł|zl|pln|eur|euro|usd|gbp|uah|грн|руб|rub|usdt|k\s?zł)(?!\p{L}))/iu
/** Nobody needs one of these for a date. */
const ALWAYS = [
  /\b(?:gift|steam|itunes|google play|apple) ?cards?\b/,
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
export const asksForMoney = (text: string) => {
  const words = wordsOf(text)
  const whole = words.join(" ")
  if (ALWAYS.some((phrase) => phrase.test(whole))) return true
  if (HARMLESS.some((phrase) => phrase.test(whole))) return false
  return words.some(asks) && (AMOUNT.test(text) || words.some(money))
}
