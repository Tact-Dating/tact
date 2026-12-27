import { requireOptionalNativeModule } from "expo"
import { Platform } from "react-native"

/** Where a face is, as parts of the picture. */
export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface Seen {
  /** Of the picture, in pixels. */
  readonly width: number
  readonly height: number
  /** The largest one first. */
  readonly faces: ReadonlyArray<Box>
}

/** Compares faces on the phone. Nothing here may run before someone agreed to COMPARING_CONSENT. */
export interface Comparer {
  readonly isSupported: boolean
  /** Only where they are, which says nothing about whose they are. */
  readonly findFaces: (uri: string) => Promise<Seen>
  /**
   * Says for each photo whether the marked face is the one in all the looks into the camera. Other
   * faces are painted over first. Null when the looks themselves don't show one person. What the
   * phone needs for it is stored in `folder`, and deleted before this returns.
   */
  readonly compare: (
    looks: ReadonlyArray<string>,
    photos: ReadonlyArray<{ readonly uri: string; readonly face: Box }>,
    folder: string,
  ) => Promise<ReadonlyArray<boolean> | null>
}

/** Our own small native part, in modules/same-face. Only iPhones with iOS 27 can do it so far. */
const native = requireOptionalNativeModule<Comparer>("SameFace")

const test: Comparer | null =
  __DEV__ && Platform.OS === "web" ? require("../dev/testComparer.ts").testComparer : null

/** Null where the phone can't compare. The marks of others show everywhere. */
export const comparer: Comparer | null = native?.isSupported ? native : test
