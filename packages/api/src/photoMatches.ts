import { Schema } from "effect"
import { AppProof } from "./faceCheck.ts"
import { Language } from "./language.ts"
import { MAX_PHOTOS, PhotoId } from "./photo.ts"

/**
 * What people agree to before their phone compares their photos with their face. Like with
 * MATCHING_CONSENT, the policy has these words in Polish and English, and a change needs a new
 * version in all languages.
 */
export const COMPARING_CONSENT = {
  version: 1,
  text: {
    pl: [
      "Jeśli się zgodzisz, Twój telefon sprawdzi, czy na zdjęciach w Twoim profilu jest ta sama twarz co podczas testu twarzy. W tym celu zamieni Twoją twarz na liczby. To dane wrażliwe (biometryczne). Nigdy nie opuszczają telefonu i są usuwane zaraz po porównaniu, tak samo jak obraz z aparatu.",
      "My dowiadujemy się tylko, które zdjęcia pasują i kiedy to sprawdzono. Inni widzą wtedy mały znak w Twoim profilu. Jeśli jakieś zdjęcie nie pasuje, widzisz to tylko Ty.",
      "Nie musisz się zgadzać. Jeśli odmówisz, nic innego w Tact się nie zmieni. W każdej chwili możesz to wyłączyć w Ustawieniach. Wtedy zniknie też znak.",
    ],
    en: [
      "If you agree, your phone checks whether the photos on your profile show the same face as your face check. For that it turns your face into numbers. These are sensitive (biometric) data. They never leave your phone and are deleted right after, and so is the camera picture.",
      "We only learn which photos matched, and when. Others then see a small mark on your profile. If a photo doesn’t match, only you see that.",
      "You don’t have to, and nothing else in Tact changes if you say no. You can stop it in Settings at any time. Then the mark goes too.",
    ],
    uk: [
      "Якщо ти погодишся, твій телефон перевірить, чи на фото у твоєму профілі те саме обличчя, що й під час перевірки обличчя. Для цього він перетворить твоє обличчя на числа. Це чутливі (біометричні) дані. Вони ніколи не залишають телефон і видаляються одразу після порівняння, як і зображення з камери.",
      "Ми дізнаємося лише, які фото збіглися і коли. Тоді інші бачать маленьку позначку у твоєму профілі. Якщо якесь фото не збігається, це бачиш лише ти.",
      "Це не обов’язково. Якщо ти відмовишся, більше нічого в Tact не зміниться. Це можна будь-коли вимкнути в налаштуваннях. Тоді зникне й позначка.",
    ],
    ru: [
      "Если ты согласишься, твой телефон проверит, то же ли лицо на фото в твоём профиле, что и при проверке лица. Для этого он превратит твоё лицо в числа. Это чувствительные (биометрические) данные. Они никогда не покидают телефон и удаляются сразу после сравнения, как и изображение с камеры.",
      "Мы узнаём только, какие фото совпали и когда. Тогда другие видят маленький знак в твоём профиле. Если какое-то фото не совпало, это видишь только ты.",
      "Это не обязательно. Если ты откажешься, больше ничего в Tact не изменится. Это можно в любой момент выключить в настройках. Тогда исчезнет и знак.",
    ],
    de: [
      "Wenn du einwilligst, prüft dein Handy, ob die Fotos in deinem Profil dasselbe Gesicht zeigen wie bei deinem Gesichtscheck. Dafür wandelt es dein Gesicht in Zahlen um. Das sind sensible (biometrische) Daten. Sie verlassen nie dein Handy und werden sofort danach gelöscht, genau wie das Kamerabild.",
      "Wir erfahren nur, welche Fotos übereinstimmen und wann das geprüft wurde. Andere sehen dann ein kleines Zeichen in deinem Profil. Wenn ein Foto nicht übereinstimmt, siehst das nur du.",
      "Du musst das nicht tun, und wenn du ablehnst, ändert sich in Tact sonst nichts. Du kannst es jederzeit in den Einstellungen beenden. Dann verschwindet auch das Zeichen.",
    ],
    es: [
      "Si aceptas, tu teléfono comprueba si las fotos de tu perfil muestran la misma cara que tu prueba facial. Para ello convierte tu cara en números. Son datos sensibles (biométricos). Nunca salen de tu teléfono y se borran justo después, igual que la imagen de la cámara.",
      "Solo sabemos qué fotos coincidieron y cuándo. Los demás ven entonces una pequeña marca en tu perfil. Si una foto no coincide, solo lo ves tú.",
      "No tienes que hacerlo, y si dices que no, nada más cambia en Tact. Puedes detenerlo en Ajustes en cualquier momento. Entonces también desaparece la marca.",
    ],
  },
} as const

export const ComparingConsent = Schema.Struct({
  version: Schema.Literal(COMPARING_CONSENT.version),
  language: Language,
})
export type ComparingConsent = typeof ComparingConsent.Type

/** What the owner of a profile sees. Nobody learns about photos that didn't match. */
export const PhotoMatches = Schema.Struct({
  /** Whether their phone may compare. */
  agreed: Schema.Boolean,
  photos: Schema.Array(PhotoId),
  /** When the last of them was compared. Null when there is none. */
  at: Schema.NullOr(Schema.Int),
})
export type PhotoMatches = typeof PhotoMatches.Type

/**
 * The photos that show the face from a live look into the camera, or from a photo that matched such
 * a look before. The code is one of the face check, and works once. A phone never sends an empty
 * list.
 */
export const NewPhotoMatches = Schema.Struct({
  code: Schema.String,
  photos: Schema.Array(PhotoId).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_PHOTOS)),
  proof: Schema.optionalKey(AppProof),
})
export type NewPhotoMatches = typeof NewPhotoMatches.Type

/** What Apple signs for them. With the photos in it, the proof is good for no others. */
export const signedFor = ({ code, photos }: Pick<NewPhotoMatches, "code" | "photos">) =>
  [code, ...photos].join(" ")
