import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export const cn = (...classes: ReadonlyArray<ClassValue>) => twMerge(clsx(classes))
