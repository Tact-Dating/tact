import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"
import { cn } from "./cn.ts"

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md text-center font-semibold no-underline transition-[scale,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:cursor-default disabled:opacity-50",
  {
    variants: {
      variant: {
        main: "bg-pine text-white",
        butter: "bg-butter text-ink",
        danger: "bg-brick text-white",
        line: "bg-white text-ink shadow-[inset_0_0_0_1.5px_var(--color-pine)]",
        /** Only words. */
        link: "font-medium underline underline-offset-4",
      },
      size: {
        large: "min-h-13 px-4 py-1.5 text-base leading-tight",
        small: "min-h-11 px-3.5 text-[15px]",
      },
    },
    compoundVariants: [{ variant: "link", className: "min-h-11 px-0 text-[15px]" }],
    defaultVariants: { variant: "main", size: "large" },
  },
)

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Part = asChild ? Slot : "button"
  return (
    <Part type="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />
  )
}
