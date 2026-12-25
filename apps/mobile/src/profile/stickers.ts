import type { Badge, Drinking, HereFor, Taste } from "@tact/api"
import type { StickerName } from "../ui/Sticker.tsx"

export const tasteStickers: Record<Taste, StickerName> = {
  conversation: "conversation",
  humor: "humor",
  curiosity: "curiosity",
  music: "music",
  // The bird stands for the good voice, and the microphone for singing.
  voice: "singing",
  dancing: "dancing",
  cooking: "cooking",
  adventures: "adventures",
  animals: "animals",
  movies: "movies",
  cuddles: "cuddles",
  singing: "voice",
  hands: "hands",
  neighbors: "neighbors",
  breakfast: "breakfast",
  kisses: "kisses",
  teasing: "teasing",
  leading: "leading",
  following: "following",
  nightSwims: "nightSwims",
  massages: "massages",
  losingAtCards: "losingAtCards",
  blindfolds: "blindfolds",
  whispering: "whispering",
  knots: "knots",
  upLate: "upLate",
}

export const hereForStickers: Record<HereFor, StickerName> = {
  date: "glasses",
  longTerm: "toothbrushes",
  casual: "sun",
  friends: "cherries",
  talking: "bubbles",
  letsSee: "dice",
}

export const drinkingStickers: Record<Drinking, StickerName> = {
  never: "drink",
  sometimes: "drink",
  often: "glasses",
}

export const badgeStickers: Record<Badge, StickerName> = {
  funny: "badge-funny",
  sexy: "badge-sexy",
  kind: "badge-kind",
  smart: "badge-smart",
  listener: "badge-listener",
  stories: "badge-stories",
  onTime: "badge-onTime",
  likePhotos: "badge-likePhotos",
}
