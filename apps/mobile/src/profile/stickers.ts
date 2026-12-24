import type { Badge, Drinking, HereFor, Taste } from "@tact/api"
import type { StickerName } from "../ui/Sticker.tsx"

export const tasteStickers: Record<Taste, StickerName> = {
  conversation: "conversation",
  humor: "humor",
  curiosity: "curiosity",
  music: "music",
  voice: "voice",
  dancing: "dancing",
  singing: "singing",
  hands: "hands",
  neighbors: "neighbors",
  breakfast: "breakfast",
  kisses: "kisses",
  teasing: "teasing",
  leading: "leading",
  following: "following",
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
