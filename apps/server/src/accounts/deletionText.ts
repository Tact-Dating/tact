import type { Language } from "@tact/api"

/**
 * Goes to someone who may not know about the email at all, so it says what happened first. Up to
 * 160 plain letters cost one text. In Ukrainian and Russian, up to 134 letters cost two.
 */
export const deletionText: Record<Language, (code: string) => string> = {
  pl: (code) =>
    `Tact: ktos prosi nas w mailu o usuniecie Twojego konta. To Ty? Odpisz nam na maila kodem ${code}. Jesli nie Ty, nikomu go nie podawaj.`,
  en: (code) =>
    `Tact: someone asked us by email to delete your account. Is it you? Answer our email with ${code}. If not, tell nobody this code.`,
  uk: (code) =>
    `Tact: хтось просить поштою видалити твій акаунт. Це ти? Надішли нам у відповідь код ${code}. Якщо ні, нікому його не кажи.`,
  ru: (code) =>
    `Tact: кто-то просит по почте удалить твой аккаунт. Это ты? Пришли нам в ответ код ${code}. Если нет, никому его не говори.`,
  de: (code) =>
    `Tact: Jemand bittet uns per E-Mail, dein Konto zu löschen. Bist du das? Antworte uns mit ${code}. Wenn nicht, gib den Code niemandem.`,
  es: (code) =>
    `Tact: alguien nos pide por email borrar tu cuenta. Si lo has pedido, responde a nuestro email con ${code}. Si no, no lo compartas con nadie.`,
}
