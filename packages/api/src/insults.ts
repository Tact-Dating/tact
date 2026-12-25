/**
 * Insults and slurs in the languages of the app. The list is short on purpose: it holds
 * what is hardly ever meant kindly, and people can report the rest. Words are compared
 * whole, without accents. An asterisk stands for any ending.
 */
const ANYWHERE = [
  // English
  ...["nigger*", "nigga*", "faggot*", "cunt", "cunts", "tranny", "trannies", "retarded"],
  ...["motherfucker*", "whore", "whores", "slut", "sluts", "fuck you", "fuck off"],
  // Polish
  ...["skurwysyn*", "skurwiel*", "spierdalaj*", "wypierdalaj*", "dziwka", "dziwki", "dziwko"],
  ...["dziwek", "cwel", "cwele", "ciota", "cioty", "czarnuch*", "pierdol sie", "zjeb", "zjeby"],
  // Ukrainian and Russian
  ...["шлюха", "шлюхи", "шлюхо", "шльондра", "шльондри", "хуесос*", "хуйло", "пидор*", "пидорас*"],
  ...["пидар*", "підор*", "підар*", "підорас*", "ниггер*", "ніггер*", "уебок", "уебище"],
  ...["уєбок", "долбоеб*", "довбойоб*", "ублюдок", "ублюдки", "гандон", "гандоны"],
  ...["иди нахуй", "йди нахуй", "пошел нахуй", "пішов нахуй"],
  // German
  ...["hurensohn*", "arschloch", "arschlocher", "fotze", "fotzen", "schlampe", "schlampen"],
  ...["schwuchtel*", "wichser*", "kanake", "kanaken", "missgeburt*", "fick dich"],
  // Spanish
  ...["maricon", "maricones", "gilipollas", "hijoputa", "hijo de puta", "hija de puta"],
  ...["subnormal", "subnormales", "sudaca", "sudacas"],
]

/** In a sentence these can be harmless. As a name they are not. */
const AS_A_NAME = [
  ...["fuck*", "shit", "bitch*", "asshole*", "bastard", "retard", "fag", "wanker", "twat"],
  ...["penis", "pussy", "dildo", "porn", "porno", "nazi", "hitler", "rapist"],
  ...["kurwa", "kurwy", "kurwo", "chuj*", "huj", "pizda", "pizdy", "cipa", "cipka", "kutas"],
  ...["jebac*", "jebany", "jebana", "dupek", "debil", "idiota", "suka", "szmata", "pedal"],
  ...["pedofil", "сука", "суки", "хуй", "пизда", "пізда", "блядь", "блять", "мразь", "чмо"],
  ...["дебил", "дебіл", "идиот", "ідіот", "жид", "жиды", "жиди", "педофил", "педофіл"],
  ...["гитлер", "гітлер", "hure", "huren", "nutte", "arsch", "ficker", "schwanz", "idiot"],
  ...["puta", "putas", "puto", "putos", "zorra", "cabron", "cabrona", "polla", "imbecil"],
]

const plain = (text: string) =>
  text
    .toLowerCase()
    .replaceAll("ł", "l")
    .replaceAll("ß", "ss")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")

const DIGITS: Record<string, string> = {
  ...{ "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" },
}

/** "k u r w a" and "k.u.r.w.a" are one word, and so is "kuuurwa". */
const joined = (words: ReadonlyArray<string>) => {
  const found: Array<string> = []
  let letters = ""
  for (const word of [...words, ""]) {
    if ([...word].length === 1) {
      letters += word
      continue
    }
    if (letters.length > 2) found.push(letters)
    letters = ""
    if (word !== "") found.push(word)
  }
  return found.map((word) => word.replace(/(.)\1{2,}/gu, "$1"))
}

const wordsOf = (text: string) => joined(text.split(/[^\p{L}\p{N}]+/u).filter((word) => word))

const patternOf = (list: ReadonlyArray<string>) => {
  const each = list.map((entry) => plain(entry).replace("*", "\\p{L}*"))
  return new RegExp(`(?<= )(${each.join("|")})(?= )`, "u")
}
const anywhere = patternOf(ANYWHERE)
const asName = patternOf([...ANYWHERE, ...AS_A_NAME])

const has = (pattern: RegExp, text: string) => {
  const typed = plain(text)
  // Digits in the place of letters, but not the numbers that are only numbers.
  const spelled = typed.replace(/\S*\p{L}\S*/gu, (word) =>
    word.replace(/[013457@$]|!(?=\p{L})/gu, (sign) => DIGITS[sign] ?? sign),
  )
  return [typed, spelled].some((each) => pattern.test(` ${wordsOf(each).join(" ")} `))
}

/** Whether a sentence insults someone. */
export const insults = (text: string) => has(anywhere, text)

/** Whether a name is an insult, or made only to shock. */
export const isInsultingName = (name: string) => has(asName, name)
