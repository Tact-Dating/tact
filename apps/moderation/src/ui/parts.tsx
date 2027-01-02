import type { KnownPerson } from "@tact/api/moderation"
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react"
import { cn } from "./cn.ts"
import { Icon, type IconName } from "./icons.tsx"

/** The title of a page. Where a page appears, reading begins here. */
export function Title({ className, children }: { className?: string; children: ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  return (
    <h1
      ref={title}
      tabIndex={-1}
      className={cn(
        "font-serif text-[34px] leading-[1.1] tracking-[-0.012em] text-balance break-words",
        className,
      )}
    >
      {children}
    </h1>
  )
}

export const Heading = ({ className, children }: { className?: string; children: ReactNode }) => (
  <h2 className={cn("font-serif text-[21px] leading-[1.18] break-words", className)}>{children}</h2>
)

/** A small line above a part of the page. */
export const Label = ({ className, ...props }: ComponentProps<"h2">) => (
  <h2 className={cn("text-sm font-semibold text-soft", className)} {...props} />
)

export const Text = ({ className, ...props }: ComponentProps<"p">) => (
  <p className={cn("text-[15px] leading-normal break-words text-soft", className)} {...props} />
)

/** Set apart on yellowish paper: what somebody wrote, or what matters for the decision. */
export const Slip = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    className={cn(
      "flex flex-col gap-2 rounded-md bg-paper px-4 py-3 text-[15px] leading-normal break-words",
      className,
    )}
    {...props}
  />
)

const tiles = {
  pine: "bg-pine text-white",
  night: "bg-night text-white",
  brick: "bg-brick text-white",
  butter: "bg-butter text-ink",
} as const

export const Tile = ({
  icon,
  color = "pine",
  className,
}: {
  icon: IconName
  color?: keyof typeof tiles
  className?: string
}) => (
  <span
    className={cn(
      "flex size-11 shrink-0 items-center justify-center rounded-md",
      tiles[color],
      className,
    )}
  >
    <Icon name={icon} size={22} />
  </span>
)

/** Their first photo, if everybody can see it anyway. Otherwise the first letter of the name. */
export const Face = ({
  person,
  className,
}: {
  person: KnownPerson | undefined
  className?: string
}) => {
  const look = cn("size-11 shrink-0 rounded-md object-cover", className)
  if (person?.photo) return <img src={person.photo} alt="" className={look} />
  const letter = Array.from(person?.name ?? "")[0]
  return (
    <span
      aria-hidden="true"
      className={cn(
        look,
        "flex items-center justify-center bg-peach font-serif text-2xl text-ink uppercase",
      )}
    >
      {letter ?? <Icon name="person" size={22} />}
    </span>
  )
}

/** One line of a list. With an address, it leads somewhere. */
export const Line = ({
  href,
  title,
  sub,
  left,
  danger = false,
  current = false,
  className,
}: {
  href: string | undefined
  title: string
  sub?: string | undefined
  left?: ReactNode
  danger?: boolean
  current?: boolean
  className?: string
}) => {
  const look = cn(
    "flex min-h-[66px] items-center gap-3.5 border-t border-line py-2 text-ink transition-colors first:border-t-0",
    className,
  )
  const words = (
    <>
      {left}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "font-serif text-[21px] leading-[1.15] break-words",
            danger && "text-brick",
          )}
        >
          {title}
        </span>
        {sub !== undefined && (
          <span className="text-sm leading-snug break-words text-soft">{sub}</span>
        )}
      </span>
    </>
  )
  if (href === undefined) return <div className={look}>{words}</div>
  return (
    <a href={href} aria-current={current ? "true" : undefined} className={look}>
      {words}
      <Icon name="go" size={20} />
    </a>
  )
}

export const Lines = ({ className, ...props }: ComponentProps<"nav">) => (
  <nav className={cn("flex flex-col", className)} {...props} />
)

/** The way back, and where in the list this is. */
export const Top = ({ back, children }: { back: string; children?: ReactNode }) => (
  <div className="-ml-2 flex min-h-11 items-center justify-between gap-3">
    <a href={back} aria-label="Back" className="flex size-11 items-center text-current">
      <Icon name="back" />
    </a>
    <span className="text-right text-sm opacity-85">{children}</span>
  </div>
)

/** Where a page is decided. It stays in reach of the thumb, on torn paper. */
export const Foot = ({
  comes = false,
  children,
}: {
  /** It wasn't there when the page appeared. */
  comes?: boolean
  children: ReactNode
}) => (
  <div
    className={cn(
      "sticky bottom-0 z-10 -mx-6 mt-auto pt-6 lg:mx-0 lg:bg-white lg:pb-6",
      comes && "animate-rise",
    )}
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 390 16"
      preserveAspectRatio="none"
      className="-mb-px block h-4 w-full fill-paper lg:hidden"
    >
      <path d="M0 9 14 6 31 8 52 4 70 7 95 5 118 9 140 6 166 8 190 4 214 7 240 5 262 9 288 6 312 8 336 4 360 7 390 5V16H0z" />
    </svg>
    <div className="flex flex-col gap-2.5 bg-paper px-6 pt-2 pb-7 lg:rounded-md lg:p-5">
      {children}
    </div>
  </div>
)

/** Two answers next to each other. */
export const Two = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-2 gap-2.5 *:h-full">{children}</div>
)

const field =
  "w-full rounded-md border-[1.5px] border-field bg-white px-4 text-ink placeholder:text-soft"

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(field, "h-13 text-[17px]", className)} {...props} />
)

export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea
    className={cn(field, "field-sizing-content min-h-24 px-3 py-2.5 text-base", className)}
    {...props}
  />
)

/** Says what went wrong, and to a screen reader at once. */
export const Problem = ({ text }: { text: string | null }) => (
  <p
    role="alert"
    className={cn(
      "animate-come rounded-md bg-brick px-4 py-3 text-white",
      text === null && "hidden",
    )}
  >
    {text}
  </p>
)

/** For pages that are tables rather than questions. */
export const Badge = ({
  className,
  urgent = false,
  ...props
}: ComponentProps<"span"> & { urgent?: boolean }) => (
  <span
    className={cn(
      "inline-flex items-center rounded-md px-2 py-0.5 text-[13px] font-medium",
      urgent ? "bg-brick text-white" : "bg-mint text-ink",
      className,
    )}
    {...props}
  />
)

/** A page on white paper. The parts that it doesn't need to know about stand around it. */
export const Page = ({
  className,
  hasTabs = false,
  children,
}: {
  className?: string
  /** On a phone, the way to the other places lies over its end. */
  hasTabs?: boolean
  children: ReactNode
}) => (
  <div
    className={cn(
      "mx-auto flex min-h-dvh w-full max-w-[640px] flex-col gap-4 px-6 pt-4 lg:min-h-0 lg:px-9 lg:pt-7 lg:pb-9",
      hasTabs && "pb-28",
      className,
    )}
  >
    {children}
  </div>
)

const grounds = { pine: "bg-pine", brick: "bg-brick", ink: "bg-ink" } as const

/** A page in one dark color: something is done, or is serious. */
export const DarkPage = ({
  ground,
  children,
}: {
  ground: keyof typeof grounds
  children: ReactNode
}) => (
  <div className={cn("on-dark min-h-dvh text-white", grounds[ground])}>
    <div className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col gap-4 px-6 pt-4 pb-7">
      {children}
    </div>
  </div>
)

/** One of several, like the answers to "What's wrong with it?". */
export const Chip = ({ on, className, ...props }: ComponentProps<"button"> & { on: boolean }) => (
  <button
    type="button"
    aria-pressed={on}
    className={cn(
      "min-h-11 cursor-pointer rounded-md px-3.5 text-[15px] font-semibold transition-colors disabled:cursor-default disabled:opacity-50",
      on ? "bg-pine text-white" : "bg-mint text-ink",
      className,
    )}
    {...props}
  />
)

/** The number of the key that does the same. Only a computer has keys. */
export const Key = ({ children }: { children: number }) => (
  <span
    aria-hidden="true"
    className="hidden size-6 shrink-0 items-center justify-center rounded bg-current/15 text-[13px] lg:inline-flex"
  >
    {children}
  </span>
)
