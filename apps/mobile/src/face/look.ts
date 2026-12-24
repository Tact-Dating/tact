import type { Look } from "./moves.ts"

/** What ML Kit measures of one face. The names are the ones of its camera plugin. */
export interface MeasuredFace {
  readonly bounds: { x: number; y: number; width: number; height: number }
  readonly frameWidth: number
  readonly frameHeight: number
  readonly yawAngle: number
  readonly pitchAngle: number
  readonly leftEyeOpenProbability?: number | undefined
  readonly rightEyeOpenProbability?: number | undefined
  readonly smilingProbability?: number | undefined
}

/**
 * ML Kit counts a head as turned above 0 when it faces the right side of the
 * picture. The plugin gives it a mirrored picture on iPhones, where a person's
 * left is on the left, and an unmirrored one on Android.
 */
export const toLook = (all: ReadonlyArray<MeasuredFace>, mirrored: boolean): Look => {
  const [face] = all
  if (face === undefined) {
    return { faces: 0, size: 0, offCenter: 0, turn: 0, tilt: 0, smile: null, eyes: null }
  }
  // The picture can lie on its side, so nothing here depends on which side is up.
  const { bounds, frameWidth, frameHeight } = face
  const short = Math.min(frameWidth, frameHeight)
  const left = face.leftEyeOpenProbability
  const right = face.rightEyeOpenProbability
  return {
    faces: all.length,
    size: Math.max(bounds.width, bounds.height) / short,
    offCenter:
      Math.max(
        Math.abs(bounds.x + bounds.width / 2 - frameWidth / 2),
        Math.abs(bounds.y + bounds.height / 2 - frameHeight / 2),
      ) / short,
    turn: mirrored ? -face.yawAngle : face.yawAngle,
    tilt: face.pitchAngle,
    smile: face.smilingProbability ?? null,
    eyes: left === undefined || right === undefined ? null : Math.max(left, right),
  }
}
