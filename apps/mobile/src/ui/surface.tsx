import { createContext, type ReactNode, useContext } from "react"
import { type Surface, type SurfaceName, surfaces } from "./theme.ts"

const Context = createContext<SurfaceName>("pine")

/** Says which paper the children stand on. It doesn't draw it. */
export const On = ({ surface, children }: { surface: SurfaceName; children: ReactNode }) => (
  <Context.Provider value={surface}>{children}</Context.Provider>
)

/** The colors for what stands on this paper. */
export const useSurface = (): Surface => surfaces[useContext(Context)]

export type Ink = "text" | "soft" | "danger" | "onMain" | "onSecond" | "onOff"

/** A color by its name on this paper, or one that is the same everywhere. */
export type Color = Ink | `#${string}` | `rgba(${string}`

export const useColor = (color: Color): string => {
  const surface = useSurface()
  return color.startsWith("#") || color.startsWith("rgba") ? color : surface[color as Ink]
}
