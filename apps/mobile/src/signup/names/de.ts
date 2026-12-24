import { type Gender, type NameList, words } from "./nameList.ts"

const ENDING = { m: "er", f: "e", n: "es" }
const fit = (word: string, gender: Gender) => word + ENDING[gender]

/** The describing words come without an ending. */
export const de: NameList = {
  describing:
    words(`Still Golden Silbern Samtig Gläsern Kupfern Violett Herbstlich Sommerlich Winterlich
Nächtlich Sonntäglich Fern Verborgen Geheim Nächst Letzt Erst Ruhig Sanft Hell Neblig
Verträumt Wandernd Funkelnd Leuchtend Rauschend Schwebend Gestreift Gefaltet Gepunktet
Bunt Grün Neugierig Glitzernd Summend Tanzend Träumend`),
  things: {
    m: words(`Hafen Kompass Balkon Garten Mond Leuchtturm Kaktus Magnet Schlüssel Atlas Rucksack Tango
Walzer Pavillon Stern Komet Brunnen Knopf Drachen Steg Fahrplan Zeppelin Apfel Koffer
Globus`),
    f: words(`Laterne Insel Brücke Melodie Postkarte Bibliothek Gondel Geige Gitarre Trompete Wolke
Tulpe Kastanie Lagune Station Schublade Wiese Landkarte Straßenbahn Mühle Murmel Zitrone
Feder Schaukel`),
    n: words(`Klavier Fenster Radio Kino Museum Echo Café Domino Mosaik Karussell Puzzle Notizbuch
Fahrrad Segel Akkordeon Boot Zelt Abteil Ticket`),
  },
  join: (word, gender, thing) => `${fit(word, gender)} ${thing}`,
}
