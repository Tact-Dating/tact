import { requireOptionalNativeModule } from "expo"
import type { Cut } from "./cut.ts"

/** Our own small native part, in modules/video-cut. */
const VideoCut = requireOptionalNativeModule<{
  cut: (source: string, from: number, to: number) => Promise<string>
}>("VideoCut")

/** Makes a new, smaller file with only this part. What was cut off never leaves the phone. */
export const cutFile = async (source: string, [from, to]: Cut) => {
  if (VideoCut !== null) return VideoCut.cut(source, from, to)
  // Browsers can't cut. There, only development gets this far.
  if (__DEV__) return source
  throw new Error("This build of the app can't cut videos")
}
