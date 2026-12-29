import type { Language } from "./language.ts"

/**
 * What phones load to write down what is said, made by TinyASR (https://github.com/dkaraush/tinyasr).
 * The version is the commit that all of it is from, also the library in apps/mobile/modules/speech.
 */
export const SPEECH_VERSION = "c2e03f2"

/** Each about 32 MB, so a phone loads one only when somebody speaks its language. */
export const SPEECH_PACKS = ["pl-cs-sk", "en-ru-uk"] as const
export type SpeechPack = (typeof SPEECH_PACKS)[number]

/**
 * Apple's own newer recognizer does better in English, German and Spanish, but has none of these.
 * The packs for those three exist too, for phones without it: "en-es-it-pt" and "fr-de".
 */
export const SPEECH_PACK_OF: { readonly [L in Language]?: SpeechPack } = {
  pl: "pl-cs-sk",
  uk: "en-ru-uk",
  ru: "en-ru-uk",
}

/** Small ones that every phone needs: one finds the language, the other one hears where somebody speaks. */
export const SPEECH_FINDER = "tinylid.bin.gz"
export const SPEECH_VOICES = "silero_vad.onnx.gz"

export const speechFileOf = (pack: SpeechPack) => `${pack}.tzf.gz` as const

export const SPEECH_FILES: ReadonlyArray<string> = [
  SPEECH_FINDER,
  SPEECH_VOICES,
  ...SPEECH_PACKS.map(speechFileOf),
]

export const speechPath = (file: string) => `/speech/${SPEECH_VERSION}/${file}`
