import type { DateIdea } from "@tact/api"
import { hereForDrawings, tasteDrawings } from "../profile/drawings.ts"
import type { Lines } from "../ui/Drawing.tsx"
import type { DayPart } from "./days.ts"

export const partDrawings: Record<DayPart, Lines> = {
  morning: [
    "M4 33 H44 M12 33 A12 12 0 0 1 36 33",
    "M24 11 V16 M9 17 L12.5 20.5 M39 17 L35.5 20.5 M12 39 H36",
  ],
  noon: [
    "M15 24 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0",
    "M24 5 V10 M24 38 V43 M5 24 H10 M38 24 H43 M10.5 10.5 L14 14 M37.5 10.5 L34 14 M10.5 37.5 L14 34 M37.5 37.5 L34 34",
  ],
  evening: [
    "M17 43 V20 H31 V43 M14 20 L18 9 H30 L34 20 Z M24 9 V5",
    "M24 26 V37 M20 14 L19 17 M28 14 L29 17 M8 12 H9 M40 12 H39 M7 20 L9 19.5 M41 20 L39 19.5",
  ],
  night: [
    "M33 31 C21 33 13 23 18 9 C8 12 5 22 9 30 C14 40 28 41 33 31 Z",
    "M32 8 V14 M29 11 H35 M39 19 V23 M37 21 H41",
  ],
}

export const ideaDrawings: Record<DateIdea, Lines> = {
  coffee: [
    "M8 18 H33 V29 C33 35 28 38 20.5 38 C13 38 8 35 8 29 Z M33 21 C42 19 42 31 32 31",
    "M16 13 C13.5 10 18.5 8 16 4 M25 13 C22.5 10 27.5 8 25 4 M5 43 H36",
  ],
  records: tasteDrawings.music,
  walk: [
    "M4 38 C12 38 13 26 20 26 C28 26 27 36 44 34 M12 27 V17 M12 5 C6 5 5 17 12 17 C19 17 18 5 12 5 Z",
    "M34 33 V24 M34 13 C29 13 28 24 34 24 C40 24 39 13 34 13 Z M9 43 H38",
  ],
  dessert: [
    "M7 24 L35 13 C40 15 42 19 42 24 Z M7 24 V38 H42 V24",
    "M20.5 11 a3.5 3.5 0 1 0 7 0 a3.5 3.5 0 1 0 -7 0 M24 7.5 C24 5 26 4 28 4 M7 31 C12 34 16 28 21 31 C26 34 31 28 36 31 C38 32 40 32 42 31",
  ],
}

export const cameraDrawing: Lines = [
  "M6 14 H15 L18 9 H30 L33 14 H42 V39 H6 Z",
  "M16.5 26 a7.5 7.5 0 1 0 15 0 a7.5 7.5 0 1 0 -15 0",
]
export const glassesDrawing = hereForDrawings.date
