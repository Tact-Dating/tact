import type { ShownFile } from "@tact/api/moderation"
import { useState } from "react"
import { cn } from "./ui/cn.ts"
import { Icon } from "./ui/icons.tsx"

const states: Record<ShownFile["state"], string | null> = {
  checking: "Not looked at yet",
  asked: "Its owner wants a person to look",
  shown: null,
  blurred: "Others see it blurred",
  refused: "Taken down",
}

/** Covered until somebody taps it, so that nothing bad jumps at anyone. */
export function File({
  file,
  large = false,
  small = false,
  second = 0,
  startsClear = false,
  onLoaded,
}: {
  file: Omit<ShownFile, "id" | "captions"> & Partial<Pick<ShownFile, "captions">>
  large?: boolean
  /** One of several in a row. It grows once somebody looks at it. */
  small?: boolean
  /** Where a video starts. */
  second?: number
  /** When somebody has just asked for it. */
  startsClear?: boolean
  /** It can be seen now. */
  onLoaded?: () => void
}) {
  const [isOpened, setIsOpened] = useState(false)
  const clear = isOpened || startsClear
  const look = cn(
    "block object-contain transition-[filter] duration-300 motion-reduce:transition-none",
    large
      ? "max-h-[62dvh] min-h-60 max-w-full lg:max-h-[68dvh]"
      : small && !clear
        ? "size-25 object-cover"
        : "h-56 max-w-full min-w-32",
    !clear && "blur-2xl",
  )
  const what = file.isVideo ? "video" : "photo"
  const state = states[file.state]
  return (
    <figure className="flex max-w-full flex-col items-start gap-1.5">
      <div className="relative max-w-full overflow-hidden rounded-md bg-mint">
        {file.isVideo ? (
          // biome-ignore lint/a11y/useMediaCaption: the words stand under it
          <video
            src={second > 0 ? `${file.path}#t=${second}` : file.path}
            controls={clear}
            playsInline
            // An iPhone loads no more than that until somebody plays it.
            onLoadedMetadata={onLoaded}
            preload="metadata"
            className={look}
          />
        ) : (
          <img
            src={file.path}
            alt={`One ${what} of this person`}
            className={look}
            onLoad={onLoaded}
          />
        )}
        {!clear && (
          <button
            type="button"
            className="absolute inset-0 flex cursor-pointer items-center justify-center"
            onClick={() => {
              setIsOpened(true)
            }}
          >
            <span className="flex min-h-11 items-center gap-2 rounded-md bg-paper px-3.5 text-[15px] font-semibold text-ink">
              <Icon name="eye" size={20} />
              <span className={cn(small && "sr-only")}>See the {what}</span>
            </span>
          </button>
        )}
      </div>
      {(state !== null || (file.captions !== undefined && file.captions.length > 0)) && (
        <figcaption className="flex max-w-80 flex-col gap-1 text-sm break-words">
          {state !== null && <span>{state}</span>}
          {file.captions !== undefined && file.captions.length > 0 && (
            <span>Captions: “{file.captions.join(" ")}”</span>
          )}
        </figcaption>
      )}
    </figure>
  )
}
