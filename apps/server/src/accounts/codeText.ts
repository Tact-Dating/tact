import type { Language } from "@tact/api"

/**
 * One text costs one price up to 160 plain letters. With any other letter, like
 * "ó" or "к", that is only 70. So these stay under 70, and the Polish one is plain.
 */
export const codeText: Record<Language, (code: string) => string> = {
  pl: (code) => `Kod Tact: ${code}. Nie podawaj go nikomu.`,
  en: (code) => `Tact code: ${code}. Don't share it with anyone.`,
  uk: (code) => `Код Tact: ${code}. Нікому його не повідомляй.`,
  ru: (code) => `Код Tact: ${code}. Никому его не сообщай.`,
  de: (code) => `Tact-Code: ${code}. Gib ihn an niemanden weiter.`,
  es: (code) => `Código de Tact: ${code}. No lo compartas con nadie.`,
}
