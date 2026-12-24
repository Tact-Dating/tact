import { type Gender, type NameList, words } from "./nameList.ts"

const fit = (word: string, gender: Gender) => {
  if (gender === "m") return word
  // "Daleki", "Daleka", "Dalekie", but "Letni", "Letnia", "Letnie".
  if (word.endsWith("ki")) return gender === "f" ? `${word.slice(0, -1)}a` : `${word}e`
  const stem = word.replace(/y$/, "")
  return gender === "f" ? `${stem}a` : `${stem}e`
}

/** The describing words are in the form for masculine things. */
export const pl: NameList = {
  describing:
    words(`Papierowy Aksamitny Bursztynowy Srebrny Szklany Miedziany Drewniany Bawełniany Lniany
Wełniany Cynamonowy Waniliowy Miodowy Cytrynowy Fioletowy Szafranowy Błękitny Granatowy
Szmaragdowy Turkusowy Księżycowy Gwiezdny Jesienny Zimowy Letni Wiosenny Poranny Wieczorny
Nocny Niedzielny Piątkowy Cichy Spokojny Odległy Daleki Ukryty Tajemniczy Wędrowny Zielony
Pastelowy Marmurowy Porcelanowy Mglisty Kieszonkowy Następny Ostatni Pierwszy`),
  things: {
    m: words(`Lampion Kompas Latawiec Parasol Zegar Balkon Most Ogród Teleskop Akordeon Fortepian
Tramwaj Bilet Notes Guzik Kaktus Klucz Magnes Żagiel Dzwonek Kapelusz Plakat Peron Atlas
Plecak Rower Tulipan Strych Namiot Księżyc Neon`),
    f: words(`Przystań Latarnia Gwiazda Kometa Walizka Pocztówka Biblioteka Wyspa Fontanna Mozaika Mapa
Melodia Kawiarnia Łódka Zatoka Gondola Harmonijka Stacja Koperta Huśtawka Filiżanka Polana
Chmura Układanka Kołysanka Gitara Szuflada`),
    n: words(`Pianino Okno Jezioro Piórko Radio Muzeum Kino Echo Molo Lustro Wiosło Pudełko Krzesło
Jabłko Domino`),
  },
  join: (word, gender, thing) => `${fit(word, gender)} ${thing}`,
}
