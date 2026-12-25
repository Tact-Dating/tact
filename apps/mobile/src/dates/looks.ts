import type { ChatDate } from "@tact/api"
import type { Texts } from "../texts/languages.ts"
import type { SceneName } from "../ui/Scene.tsx"
import { ideaScenes } from "./stickers.ts"

type Plan = Pick<ChatDate, "idea" | "place">

/** Without one of the four ideas, their own words are the title. */
export const titleOf = ({ idea, place }: Plan, { dates }: Texts) =>
  idea === null ? place || dates.justMeet : dates.ideas[idea]

export const sceneOf = ({ idea }: Plan): SceneName => (idea === null ? "river" : ideaScenes[idea])
