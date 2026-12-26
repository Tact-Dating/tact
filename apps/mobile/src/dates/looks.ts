import type { ChatDate, UserId } from "@tact/api"
import type { Texts } from "../texts/languages.ts"
import type { SceneName } from "../ui/Scene.tsx"
import { ideaScenes } from "./stickers.ts"

type Plan = Pick<ChatDate, "idea" | "place">

/** Without one of the four ideas, their own words are the title. */
export const titleOf = ({ idea, place }: Plan, { dates }: Texts) =>
  idea === null ? place || dates.justMeet : dates.ideas[idea]

/** Over a question that nobody has answered yet. */
export const askedTitle = (
  { askedBy, instead }: ChatDate,
  me: UserId | null,
  name: string,
  { dates }: Texts,
) => {
  if (askedBy === me) return instead ? dates.youSuggest : dates.youAsk(name)
  return instead ? dates.theySuggest(name) : dates.theyAsk(name)
}

/** Always the same edge for the same date, whichever of its times is picked. */
export const seedOf = ({ startsAt, times }: ChatDate) =>
  ((times.at(-1) ?? startsAt) / 3_600_000) % 50

export const sceneOf = ({ idea }: Plan): SceneName => (idea === null ? "river" : ideaScenes[idea])
