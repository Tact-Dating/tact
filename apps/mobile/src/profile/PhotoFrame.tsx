import type { ReactNode } from "react"
import { Frame } from "../ui/Paper.tsx"

/** Each place has its own, like photos that someone laid on a table. */
const TILTS = [-2, 2.5, -1.5] as const

/** Around a photo of the own profile. */
export const PhotoFrame = ({ at, children }: { at: number; children: ReactNode }) => (
  <Frame seed={at * 5 + 3} tilt={TILTS[at] ?? 0} style={{ flex: 1 }}>
    {children}
  </Frame>
)
