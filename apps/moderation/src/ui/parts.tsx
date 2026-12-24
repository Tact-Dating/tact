import type { ComponentProps } from "react"
import { cn } from "./cn.ts"

export const Card = ({ className, ...props }: ComponentProps<"section">) => (
  <section
    className={cn("flex flex-col gap-4 rounded-xl border border-border bg-card p-5", className)}
    {...props}
  />
)

export const CardTitle = ({ className, children, ...props }: ComponentProps<"h2">) => (
  <h2 className={cn("text-lg font-semibold", className)} {...props}>
    {children}
  </h2>
)

export const Badge = ({
  className,
  urgent = false,
  ...props
}: ComponentProps<"span"> & { urgent?: boolean }) => (
  <span
    className={cn(
      "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
      urgent ? "border-danger text-danger" : "border-border text-muted-foreground",
      className,
    )}
    {...props}
  />
)

const field =
  "w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(field, "h-10", className)} {...props} />
)

export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea className={cn(field, "min-h-20 py-2", className)} {...props} />
)

export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cn(field, "h-10", className)} {...props} />
)

/** Says what went wrong, and to a screen reader at once. */
export const Problem = ({ text }: { text: string | null }) => (
  <p role="alert" className={cn("text-sm text-danger", text === null && "hidden")}>
    {text}
  </p>
)
