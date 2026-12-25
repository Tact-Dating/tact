import { Schema } from "effect"
import { oneOf } from "./words.ts"

/** Words with spaces between them, without accents. An asterisk stands for any ending. */
const Words = Schema.String

/**
 * What people call other apps, and how they ask for money. The app has the lists that were
 * there when it was built, and asks the server for newer ones, so that a new word needs no new
 * app. Lists only, never patterns: a wrong one must not be able to stop the app.
 */
export const WordLists = Schema.Struct({
  /** The apps people move to, with what they call them in the languages of the app. */
  apps: Schema.Array(Schema.Struct({ app: Schema.String, names: Words })),
  /** On a profile there is hardly another reason to name one of these. */
  notOnProfiles: Words,
  /** What follows an app's name in a sentence about something else. */
  notAName: Words,
  /** Giving it to whoever writes: "send me", "wyślij mi", "позич". */
  asksToGive: Words,
  /** Together with one of those it asks for money. */
  money: Words,
  /** Enough alone, and nobody needs one of these for a date. Several words each. */
  asksForMoney: Schema.Array(Schema.String),
})
export type WordLists = typeof WordLists.Type

/** Add new words here and deploy the server. Apps have them within a day. */
export const WORD_LISTS: WordLists = {
  apps: [
    {
      app: "Telegram",
      names: "telegram* telega telege telegu tg телеграм* телега телеге телегу телезі тг",
    },
    {
      app: "Instagram",
      names:
        "instagram* insta inst instie ig инстаграм* инста инсте инсту інстаграм* інста інсті інсту",
    },
    {
      app: "WhatsApp",
      names: "whatsapp* whatsap watsap* wapp whatsup вотсап* ватсап* вацап* вотсапп*",
    },
    {
      app: "Messenger",
      names: "messenger* мессенджер* месенджер*",
    },
    {
      app: "Facebook",
      names: "facebook* fb fejs* facebuk* фейсбук* фб",
    },
    {
      app: "Snapchat",
      names: "snapchat* snap snapa snapie снапчат* снап",
    },
    {
      app: "Signal",
      names: "signal signalu сигнал сігнал сигнале",
    },
    {
      app: "Viber",
      names: "viber* вайбер* вібер* вибер",
    },
    {
      app: "TikTok",
      names: "tiktok* тикток* тікток*",
    },
    {
      app: "Threads",
      names: "threads тредс",
    },
    {
      app: "Discord",
      names: "discord* дискорд* діскорд*",
    },
    {
      app: "VK",
      names: "vk vkontakte вк вконтакте",
    },
  ],
  notOnProfiles: `
    instagram* snapchat* telegram* whatsapp* onlyfans tiktok* discord* viber*
    инстаграм* інстаграм* телеграм* вотсап* ватсап* вайбер* тикток* тікток* дискорд* діскорд*
  `,
  notAName: `
    account profile stories story reels posts photos pictures videos handle username name link please
    private public empty boring dead deleted gone old new hidden blocked secret down there here now
    lover addict fan model free girl boy
    yes yeah yep nope sure okay maybe later sorry none nothing never what which where who same also too
    konto profil relacje zdjecia nazwa prywatne puste stare nowe usuniete tutaj teraz pozniej niestety
    jasne pewnie moze zaraz potem brak nieaktywne lepiej tylko tez
    privat leer langweilig geloscht alt neu hier jetzt spater leider klar gerne vielleicht keins
    privado privada vacio vacia aburrido borrado viejo nuevo aqui ahora luego claro vale quiza tampoco
    cuenta perfil fotos historias
  `,
  asksToGive: `
    send lend borrow loan transfer pay wire venmo topup
    wyslij wyslesz przeslij przeslesz przelej przelejesz przelew pozycz pozyczysz pozyczyc pozyczka zaplac zaplacisz
    podeslij doladuj doladujesz wplac wplacisz
    надішли надішлеш скинь скинеш перекажи перекажеш позич позичиш позичити заплати заплатиш поповни переведи переведеш
    пришли пришлешь скинешь одолжи одолжишь одолжить займи займешь переведешь оплати оплатишь пополни вышли
    schick schicke schickst sende sendest leih leihe leihst leihen uberweis uberweise uberweist bezahl bezahlst zahlst
    envia enviame enviarme envias manda mandame mandarme mandas presta prestame prestarme prestas transfiere
    transfiereme transferirme paga pagame pagarme
  `,
  money: `
    money cash dollars euros euro bucks blik paypal revolut zelle bitcoin btc usdt crypto giftcard
    pieniadze pieniedzy kasa kase kasy hajs hajsu forsa forse zlotych zlote zlotowek stowe stowke
    гроші грошей гривень гривні злотих кошти крипту крипта карту картку блік
    деньги денег рублей гривен злотых евро євро доллары долларов доларів блик биткоин
    geld kohle krypto
    dinero pasta plata cripto criptomonedas bizum
  `,
  asksForMoney: [
    ...["gift card", "gift cards", "steam card", "itunes card", "google play card", "apple card"],
  ],
}

type IsOne = (word: string) => boolean

export interface WordRules {
  readonly apps: ReadonlyArray<{ readonly app: string; readonly isName: IsOne }>
  readonly notOnProfiles: IsOne
  readonly notAName: IsOne
  readonly asksToGive: IsOne
  readonly money: IsOne
}

const known = new WeakMap<WordLists, WordRules>()

/** The lists, ready to compare. They are read again for each message, so this is kept. */
export const rulesOf = (lists: WordLists): WordRules => {
  const kept = known.get(lists)
  if (kept !== undefined) return kept
  const rules = {
    apps: lists.apps.map(({ app, names }) => ({ app, isName: oneOf(names) })),
    notOnProfiles: oneOf(lists.notOnProfiles),
    notAName: oneOf(lists.notAName),
    asksToGive: oneOf(lists.asksToGive),
    money: oneOf(lists.money),
  }
  known.set(lists, rules)
  return rules
}
