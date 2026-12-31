import type { DateIdea } from "@tact/api"
import type { SceneName } from "../ui/Scene.tsx"
import type { StickerName } from "../ui/Sticker.tsx"
import type { DAY_PARTS } from "./days.ts"

/** The pictures of the parts of a day are called like them. */
export const partStickers = {
  morning: "morning",
  noon: "noon",
  evening: "evening",
  night: "night",
} as const satisfies Record<(typeof DAY_PARTS)[number], StickerName>

export const ideaStickers = {
  coffee: "coffee",
  records: "records",
  walk: "walk",
  dessert: "dessert",
  movie: "popcorn",
  dinner: "dinner",
  museum: "museum",
  bowling: "bowling",
  concert: "concert",
} as const satisfies Record<DateIdea, StickerName>

/** On top of the card in the chat. */
export const ideaScenes = {
  coffee: "window",
  records: "night",
  walk: "park",
  dessert: "lantern",
  movie: "night",
  dinner: "lantern",
  museum: "sunrise",
  bowling: "night",
  concert: "night",
} as const satisfies Record<DateIdea, SceneName>
