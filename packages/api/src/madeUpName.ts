import { Language } from "./language.ts"
import { NAME_LENGTH } from "./name.ts"

type Gender = "m" | "f" | "n"
/** One word in every language, in the order of `Language`: pl, en, uk, ru, de, es. */
type Describing = readonly [string, string, string, string, string, string]
type Gendered = `${Gender} ${string}`
/** The same with the grammatical gender, because the describing word has to match it. */
type Thing = readonly [Gendered, Gendered, Gendered, Gendered, Gendered, Gendered]

/*
 * Any describing word goes with any thing, in every language. So none may say something about a
 * person: no bodies, ages, origins, beliefs or anything that could be read as an insult, also as
 * slang. That is why "blue" is missing (Russian) and "bicycle" too (English).
 *
 * A saved name is recognized by these words. Taking one out leaves the names that have it in the
 * language they were made in.
 */

/** In the form for masculine things. The German ones come without an ending. */
const DESCRIBING: ReadonlyArray<Describing> = [
  ["Cichy", "Quiet", "Тихий", "Тихий", "Still", "Silencioso"],
  ["Spokojny", "Calm", "Спокійний", "Спокойный", "Ruhig", "Tranquilo"],
  ["Złoty", "Golden", "Золотий", "Золотой", "Golden", "Dorado"],
  ["Srebrny", "Silver", "Срібний", "Серебряный", "Silbern", "Plateado"],
  ["Miedziany", "Copper", "Мідний", "Медный", "Kupfern", "de Cobre"],
  ["Papierowy", "Paper", "Паперовий", "Бумажный", "Papiern", "de Papel"],
  ["Aksamitny", "Velvet", "Оксамитовий", "Бархатный", "Samtig", "Aterciopelado"],
  ["Jedwabny", "Silk", "Шовковий", "Шёлковый", "Seiden", "de Seda"],
  ["Szklany", "Glass", "Скляний", "Стеклянный", "Gläsern", "de Cristal"],
  ["Marmurowy", "Marble", "Мармуровий", "Мраморный", "Marmorn", "de Mármol"],
  ["Miodowy", "Honey", "Медовий", "Медовый", "Honiggelb", "de Miel"],
  ["Cytrynowy", "Lemon", "Лимонний", "Лимонный", "Zitronig", "de Limón"],
  ["Miętowy", "Mint", "М’ятний", "Мятный", "Minzgrün", "de Menta"],
  ["Szafranowy", "Saffron", "Шафрановий", "Шафрановый", "Safrangelb", "de Azafrán"],
  ["Turkusowy", "Turquoise", "Бірюзовий", "Бирюзовый", "Türkisblau", "Turquesa"],
  ["Szmaragdowy", "Emerald", "Смарагдовий", "Изумрудный", "Smaragdgrün", "Esmeralda"],
  ["Zielony", "Green", "Зелений", "Зелёный", "Grün", "Verde"],
  ["Fioletowy", "Violet", "Фіолетовий", "Фиолетовый", "Violett", "Violeta"],
  ["Pasiasty", "Striped", "Смугастий", "Полосатый", "Gestreift", "de Rayas"],
  ["Malowany", "Painted", "Мальований", "Расписной", "Bemalt", "Pintado"],
  ["Jesienny", "Autumn", "Осінній", "Осенний", "Herbstlich", "Otoñal"],
  ["Zimowy", "Winter", "Зимовий", "Зимний", "Winterlich", "Invernal"],
  ["Letni", "Summer", "Літній", "Летний", "Sommerlich", "de Verano"],
  ["Poranny", "Morning", "Ранковий", "Утренний", "Morgendlich", "Matinal"],
  ["Wieczorny", "Evening", "Вечірній", "Вечерний", "Abendlich", "Vespertino"],
  ["Nocny", "Night", "Нічний", "Ночной", "Nächtlich", "Nocturno"],
  ["Piątkowy", "Friday", "П’ятничний", "Пятничный", "Freitäglich", "del Viernes"],
  ["Niedzielny", "Sunday", "Недільний", "Воскресный", "Sonntäglich", "de Domingo"],
  ["Mglisty", "Foggy", "Туманний", "Туманный", "Neblig", "de Niebla"],
  ["Deszczowy", "Rainy", "Дощовий", "Дождливый", "Regnerisch", "de Lluvia"],
  ["Śnieżny", "Snowy", "Сніжний", "Снежный", "Verschneit", "Nevado"],
  ["Słoneczny", "Sunny", "Сонячний", "Солнечный", "Sonnig", "Soleado"],
  ["Jasny", "Bright", "Яскравий", "Яркий", "Leuchtend", "Brillante"],
  ["Daleki", "Distant", "Далекий", "Далёкий", "Fern", "Lejano"],
  ["Ukryty", "Hidden", "Прихований", "Скрытый", "Verborgen", "Escondido"],
  ["Tajny", "Secret", "Таємний", "Тайный", "Geheim", "Secreto"],
  ["Ciekawy", "Curious", "Допитливий", "Любопытный", "Neugierig", "Curioso"],
  ["Magiczny", "Magic", "Чарівний", "Волшебный", "Magisch", "Mágico"],
]

/** English things have no gender, so they are all "n". */
const THINGS: ReadonlyArray<Thing> = [
  ["m Lampion", "n Lantern", "m Ліхтарик", "m Фонарик", "f Laterne", "m Farol"],
  ["m Kompas", "n Compass", "m Компас", "m Компас", "m Kompass", "f Brújula"],
  ["m Parasol", "n Umbrella", "f Парасоля", "m Зонт", "m Schirm", "m Paraguas"],
  ["m Most", "n Bridge", "m Міст", "m Мост", "f Brücke", "m Puente"],
  ["m Ogród", "n Garden", "m Сад", "m Сад", "m Garten", "m Jardín"],
  ["m Teleskop", "n Telescope", "m Телескоп", "m Телескоп", "n Teleskop", "m Telescopio"],
  ["m Akordeon", "n Accordion", "m Акордеон", "m Аккордеон", "n Akkordeon", "m Acordeón"],
  ["n Pianino", "n Piano", "n Піаніно", "n Пианино", "n Klavier", "m Piano"],
  ["f Gitara", "n Guitar", "f Гітара", "f Гитара", "f Gitarre", "f Guitarra"],
  ["f Harfa", "n Harp", "f Арфа", "f Арфа", "f Harfe", "f Arpa"],
  ["f Orkiestra", "n Orchestra", "m Оркестр", "m Оркестр", "n Orchester", "f Orquesta"],
  ["f Melodia", "n Melody", "f Мелодія", "f Мелодия", "f Melodie", "f Melodía"],
  ["m Walc", "n Waltz", "m Вальс", "m Вальс", "m Walzer", "m Vals"],
  ["n Tango", "n Tango", "n Танго", "n Танго", "m Tango", "m Tango"],
  ["n Echo", "n Echo", "n Відлуння", "n Эхо", "n Echo", "m Eco"],
  ["n Radio", "n Radio", "n Радіо", "n Радио", "n Radio", "f Radio"],
  ["n Kino", "n Cinema", "n Кіно", "n Кино", "n Kino", "m Cine"],
  ["m Teatr", "n Theater", "m Театр", "m Театр", "n Theater", "m Teatro"],
  ["f Karuzela", "n Carousel", "f Карусель", "f Карусель", "n Karussell", "m Carrusel"],
  ["n Domino", "n Domino", "n Доміно", "n Домино", "n Domino", "m Dominó"],
  ["f Mozaika", "n Mosaic", "f Мозаїка", "f Мозаика", "n Mosaik", "m Mosaico"],
  ["m Tramwaj", "n Tram", "m Трамвай", "m Трамвай", "f Straßenbahn", "m Tranvía"],
  ["m Bilet", "n Ticket", "m Квиток", "m Билет", "n Ticket", "m Billete"],
  ["f Stacja", "n Station", "f Станція", "f Станция", "m Bahnhof", "f Estación"],
  ["m Notes", "n Notebook", "m Блокнот", "m Блокнот", "n Notizbuch", "m Cuaderno"],
  ["f Pocztówka", "n Postcard", "f Листівка", "f Открытка", "f Postkarte", "f Postal"],
  ["f Koperta", "n Envelope", "m Конверт", "m Конверт", "m Umschlag", "m Sobre"],
  ["f Biblioteka", "n Library", "f Бібліотека", "f Библиотека", "f Bibliothek", "f Biblioteca"],
  ["m Atlas", "n Atlas", "m Атлас", "m Атлас", "m Atlas", "m Atlas"],
  ["f Mapa", "n Map", "f Мапа", "f Карта", "f Karte", "m Mapa"],
  ["m Klucz", "n Key", "m Ключ", "m Ключ", "m Schlüssel", "f Llave"],
  ["n Okno", "n Window", "n Вікно", "n Окно", "n Fenster", "f Ventana"],
  ["n Lustro", "n Mirror", "n Дзеркало", "n Зеркало", "m Spiegel", "m Espejo"],
  ["f Poduszka", "n Cushion", "f Подушка", "f Подушка", "n Kissen", "m Cojín"],
  ["f Wyspa", "n Island", "m Острів", "m Остров", "f Insel", "f Isla"],
  ["n Jezioro", "n Lake", "n Озеро", "n Озеро", "m See", "m Lago"],
  ["f Rzeka", "n River", "f Річка", "f Река", "m Fluss", "m Río"],
  ["f Przystań", "n Harbor", "f Гавань", "f Гавань", "m Hafen", "m Puerto"],
  ["f Łódka", "n Boat", "m Човен", "f Лодка", "n Boot", "m Barco"],
  ["f Polana", "n Meadow", "f Галявина", "f Поляна", "f Wiese", "m Prado"],
  ["f Chmura", "n Cloud", "f Хмара", "n Облако", "f Wolke", "f Nube"],
  ["m Księżyc", "n Moon", "m Місяць", "f Луна", "m Mond", "f Luna"],
  ["f Kometa", "n Comet", "f Комета", "f Комета", "m Komet", "m Cometa"],
  ["f Planeta", "n Planet", "f Планета", "f Планета", "m Planet", "m Planeta"],
  ["m Kaktus", "n Cactus", "m Кактус", "m Кактус", "m Kaktus", "m Cactus"],
  ["m Tulipan", "n Tulip", "m Тюльпан", "m Тюльпан", "f Tulpe", "m Tulipán"],
  ["f Koniczyna", "n Clover", "f Конюшина", "m Клевер", "m Klee", "m Trébol"],
  ["n Jabłko", "n Apple", "n Яблуко", "n Яблоко", "m Apfel", "f Manzana"],
  ["f Pomarańcza", "n Orange", "m Апельсин", "m Апельсин", "f Orange", "f Naranja"],
]

/** Puts both words together, with the ending that the thing asks for. */
const join: Record<Language, (word: string, gender: Gender, thing: string) => string> = {
  pl: (word, gender, thing) => {
    if (gender === "m") return `${word} ${thing}`
    // "Daleki", "Daleka", "Dalekie", but "Letni", "Letnia", "Letnie".
    if (word.endsWith("ki")) {
      return `${gender === "f" ? `${word.slice(0, -1)}a` : `${word}e`} ${thing}`
    }
    return `${word.replace(/y$/, "")}${gender === "f" ? "a" : "e"} ${thing}`
  },
  en: (word, _, thing) => `${word} ${thing}`,
  uk: (word, gender, thing) => {
    if (gender === "m") return `${word} ${thing}`
    // "Літній", "Літня", "Літнє", but "Тихий", "Тиха", "Тихе".
    const [f, n] = word.endsWith("ій") ? ["я", "є"] : ["а", "е"]
    return `${word.slice(0, -2)}${gender === "f" ? f : n} ${thing}`
  },
  ru: (word, gender, thing) => {
    if (gender === "m") return `${word} ${thing}`
    // "Летний", "Летняя", "Летнее", but "Тихий", "Тихая", "Тихое".
    const [f, n] = word.endsWith("ний") ? ["яя", "ее"] : ["ая", "ое"]
    return `${word.slice(0, -2)}${gender === "f" ? f : n} ${thing}`
  },
  de: (word, gender, thing) => `${word}${{ m: "er", f: "e", n: "es" }[gender]} ${thing}`,
  // "Dorado" becomes "Dorada". Words like "Verde" and "de Domingo" never change.
  es: (word, gender, thing) =>
    `${thing} ${gender === "f" && !word.startsWith("de") ? word.replace(/o$/, "a") : word}`,
}

type MadeUpName = Record<Language, string>

const inEvery = (describing: Describing, thing: Thing): MadeUpName => {
  const inOne = (language: Language) => {
    const at = Language.literals.indexOf(language)
    const [gender, word] = (thing[at] as Gendered).split(" ") as [Gender, string]
    return join[language](describing[at] as string, gender, word)
  }
  return {
    pl: inOne("pl"),
    en: inOne("en"),
    uk: inOne("uk"),
    ru: inOne("ru"),
    de: inOne("de"),
    es: inOne("es"),
  }
}

let made: ReadonlyArray<MadeUpName> | undefined

/** Each name that fits in every language. Made when first needed, as most starts don't. */
export const madeUpNames = (): ReadonlyArray<MadeUpName> => {
  made ??= DESCRIBING.flatMap((describing) =>
    THINGS.map((thing) => inEvery(describing, thing)),
  ).filter((name) => Object.values(name).every((each) => [...each].length <= NAME_LENGTH.max))
  return made
}

/** A made-up name like "Paper Lantern", different from the one before. */
export const madeUpName = (language: Language, before = ""): string => {
  const all = madeUpNames()
  const name = (all[Math.floor(Math.random() * all.length)] as MadeUpName)[language]
  return name === before ? madeUpName(language, before) : name
}

let known: ReadonlyMap<string, MadeUpName> | undefined

/**
 * A name the way this reader sees it: a made-up one in their language, whatever language it was
 * made in, and any other just as it was typed.
 */
export const nameIn = (language: Language, name: string): string => {
  known ??= new Map(madeUpNames().flatMap((all) => Object.values(all).map((each) => [each, all])))
  return known.get(name)?.[language] ?? name
}
