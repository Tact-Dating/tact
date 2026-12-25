import type { ShownFile } from "@tact/api/moderation"
import { useState } from "react"
import { cn } from "./ui/cn.ts"
import { Badge } from "./ui/parts.tsx"

const states: Record<ShownFile["state"], string | null> = {
  checking: "Not checked yet",
  asked: "The owner asks for a person",
  shown: null,
  blurred: "Others see it blurred",
  refused: "Refused",
}

/** Pictures start blurred, so nobody sees something bad without wanting to. */
export function File({
  file,
  large = false,
  second = 0,
  startsClear = false,
}: {
  file: Omit<ShownFile, "id" | "captions"> & Partial<Pick<ShownFile, "captions">>
  large?: boolean
  /** Where a video starts. */
  second?: number
  /** When somebody has just asked for it. */
  startsClear?: boolean
}) {
  const [clear, setClear] = useState(startsClear)
  const size = large ? "max-h-[70dvh] min-h-60 max-w-full" : "h-52"
  const look = cn("rounded-lg bg-muted object-contain transition", size, !clear && "blur-2xl")
  const what = file.isVideo ? "video" : "photo"
  const state = states[file.state]
  return (
    <figure className="flex flex-col items-start gap-2">
      <div className="overflow-hidden rounded-lg">
        {file.isVideo ? (
          // biome-ignore lint/a11y/useMediaCaption: the words stand under it
          <video
            src={second > 0 ? `${file.path}#t=${second}` : file.path}
            controls={clear}
            preload="metadata"
            className={look}
          />
        ) : (
          <img src={file.path} alt={`One ${what} of this person`} className={look} />
        )}
      </div>
      <figcaption className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          aria-pressed={clear}
          className="cursor-pointer underline underline-offset-4"
          onClick={() => setClear(!clear)}
        >
          {clear ? `Blur the ${what}` : `Show the ${what}`}
        </button>
        {state !== null && <Badge>{state}</Badge>}
      </figcaption>
      {file.captions !== undefined && file.captions.length > 0 && (
        <p className="max-w-80 text-sm break-words">Captions: “{file.captions.join(" ")}”</p>
      )}
    </figure>
  )
}
