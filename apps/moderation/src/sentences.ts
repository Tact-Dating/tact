import type { Language, ReportReason } from "@tact/api"

type Sentences = Record<Exclude<ReportReason, "other">, string>

/**
 * What the moderator says about a decision, ready to send or to change. They never say who
 * reported, and fit every gender. Nobody who grew up with the language has read the others yet.
 */
const sentences: Record<Language, Sentences> = {
  en: {
    threats: "You threatened or insulted someone in a chat.",
    sexual: "You sent someone sexual content that they didn’t want.",
    fake: "The photos on your profile look like somebody else.",
    money: "You asked for money or offered something for sale in a chat.",
    under18:
      "Something in your profile or a chat suggests that you may not be 18. Tact is only for adults.",
  },
  pl: {
    threats: "W czacie padły z Twojej strony groźby lub obelgi.",
    sexual: "Ktoś dostał od Ciebie treści seksualne, których nie chciał.",
    fake: "Zdjęcia w profilu wyglądają na kogoś innego.",
    money: "W czacie pojawiła się prośba o pieniądze albo oferta sprzedaży.",
    under18:
      "Coś w profilu lub czacie wskazuje, że możesz nie mieć 18 lat. Tact jest tylko dla dorosłych.",
  },
  uk: {
    threats: "У чаті з твого боку були погрози або образи.",
    sexual: "Хтось отримав від тебе сексуальний контент, якого не хотів.",
    fake: "На фото у твоєму профілі, схоже, хтось інший.",
    money: "У чаті з твого боку було прохання про гроші або пропозиція щось купити.",
    under18:
      "Щось у профілі або чаті вказує, що тобі може не бути 18 років. Tact лише для дорослих.",
  },
  ru: {
    threats: "В чате с твоей стороны были угрозы или оскорбления.",
    sexual: "Кто-то получил от тебя сексуальный контент, которого не хотел.",
    fake: "На фото в твоём профиле, похоже, кто-то другой.",
    money: "В чате с твоей стороны была просьба о деньгах или предложение что-то купить.",
    under18:
      "Что-то в профиле или чате указывает, что тебе может не быть 18 лет. Tact только для взрослых.",
  },
  de: {
    threats: "Du hast in einem Chat jemanden bedroht oder beleidigt.",
    sexual: "Du hast jemandem sexuelle Inhalte geschickt, die nicht erwünscht waren.",
    fake: "Die Fotos in deinem Profil scheinen jemand anderen zu zeigen.",
    money: "Du hast in einem Chat um Geld gebeten oder etwas zum Kauf angeboten.",
    under18:
      "Etwas in deinem Profil oder einem Chat deutet darauf hin, dass du noch nicht 18 bist. Tact ist nur für Erwachsene.",
  },
  es: {
    threats: "En un chat amenazaste o insultaste a alguien.",
    sexual: "Enviaste a alguien contenido sexual que no quería.",
    fake: "Las fotos de tu perfil parecen ser de otra persona.",
    money: "En un chat pediste dinero u ofreciste algo a la venta.",
    under18:
      "Algo en tu perfil o en un chat indica que quizá no tengas 18 años. Tact es solo para adultos.",
  },
}

/** Empty for "other", because only the moderator knows what that was. */
export const sentenceFor = (language: Language, rule: ReportReason) =>
  rule === "other" ? "" : sentences[language][rule]
