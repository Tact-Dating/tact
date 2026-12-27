/**
 * Decides from what the camera sees whether a live person follows along. It gets
 * numbers only, never a picture, and forgets them with the next ones.
 *
 * It stops a photo and a video made beforehand, because the moves and their order
 * change every time. It does not stop someone who prepares well.
 */

export const MOVES = ["left", "right", "up", "down", "smile", "blink"] as const
export type Move = (typeof MOVES)[number]

/** How many of the moves one check asks for. */
export const MOVES_IN_A_CHECK = 4

/** One moment in front of the camera. Directions are the person's own. */
export interface Look {
  /** How many faces there are. The rest is about the first one. */
  readonly faces: number
  /** Height of the face, as a part of the picture's shorter side. */
  readonly size: number
  /** How far the face is from the middle: 0 is there, 0.5 is at the edge. */
  readonly offCenter: number
  /** Degrees. Above 0 the head is turned to the person's left. */
  readonly turn: number
  /** Degrees. Above 0 the head is tilted up. */
  readonly tilt: number
  /** From 0 to 1, or null when it can't be told. */
  readonly smile: number | null
  /** The same for the eye that is open wider, so a wink is no blink. */
  readonly eyes: number | null
}

export type Failure =
  /** No face in the circle for too long, often because it is too dark. */
  | "notSeen"
  /** So near that the circle can't hold the face, or the camera lost it there. */
  | "tooClose"
  /** More than one face for too long. */
  | "notAlone"
  /** The face was there, but the move did not come. */
  | "noMove"

export interface Check {
  readonly moves: ReadonlyArray<Move>
  readonly step: "closer" | "ahead" | "moving" | "passed" | "failed"
  /** How many moves are done. */
  readonly done: number
  readonly failure: Failure | null
  /** They turned left instead of right, or the other way round. */
  readonly wrongWay: boolean
  /** The face is too big for the circle, or was when the camera lost it. */
  readonly tooClose: boolean
  /** No face for a moment, so nobody can tell whether it is too far or too near. */
  readonly lost: boolean
  readonly stepSince: number
  /** The last time a face was there. */
  readonly seenAt: number
  /** Since when there is more than one. */
  readonly crowdSince: number | null
  /** Since when they do what this step asks for. */
  readonly heldSince: number | null
  /** How they hold their head when they look straight at the phone. */
  readonly rest: { readonly turn: number; readonly tilt: number }
  /** They were back at rest, so what comes now is a new move. */
  readonly ready: boolean
  readonly blinks: number
  readonly shutSince: number | null
}

const LIMITS = {
  /** Milliseconds. */
  closer: 45_000,
  ahead: 20_000,
  moving: 20_000,
  unseen: 3_000,
  lost: 1_000,
  crowd: 3_000,
  hold: 300,
  holdAhead: 700,
  /** Eyes that stay shut for longer than this did not blink. */
  blink: 1_000,
}

const near = {
  /** The dotted oval is a bit bigger than this, so filling it is enough. */
  size: 0.55,
  /** As wide as most of the window. A bit nearer and the camera loses the face. */
  biggest: 0.88,
  offCenter: 0.18,
}
/** Someone who is there may move a little before the outline comes back. */
const nearStill = { size: 0.47, biggest: 1, offCenter: 0.25 }
/** While moving, a face may get smaller, but not leave. */
const STILL_THERE = 0.35
/** Someone too close has to move back by this much, so the words don't flicker. */
const BACK = 0.06

const TURNED = 25
const TILTED = 10
const EYES = { shut: 0.25, open: 0.6 }
const SMILE = { off: 0.5, on: 0.75 }

/** Whether the face is where it should be. `was` keeps the answer from flickering. */
export const isInPlace = (look: Look, was = false) => {
  const { size, biggest, offCenter } = was ? nearStill : near
  return (
    look.faces === 1 && look.size >= size && look.size <= biggest && look.offCenter <= offCenter
  )
}

const isTooClose = (check: Check, look: Look) => {
  const { biggest } = check.step === "closer" ? near : nearStill
  return look.size > (check.tooClose ? biggest - BACK : biggest)
}

/** Different moves in a different order on each try. */
export const pickMoves = (random: () => number = Math.random): ReadonlyArray<Move> => {
  const left: Array<Move> = [...MOVES]
  return Array.from(
    { length: MOVES_IN_A_CHECK },
    () => left.splice(Math.floor(random() * left.length), 1)[0] as Move,
  )
}

export const begin = (moves: ReadonlyArray<Move>, now: number): Check => ({
  moves,
  step: "closer",
  done: 0,
  failure: null,
  wrongWay: false,
  tooClose: false,
  lost: false,
  stepSince: now,
  seenAt: now,
  crowdSince: null,
  heldSince: null,
  rest: { turn: 0, tilt: 0 },
  ready: false,
  blinks: 0,
  shutSince: null,
})

const isOver = ({ step }: Check) => step === "passed" || step === "failed"

const next = (check: Check, now: number, change: Partial<Check>): Check => ({
  ...check,
  stepSince: now,
  heldSince: null,
  ready: false,
  blinks: 0,
  shutSince: null,
  wrongWay: false,
  tooClose: false,
  lost: false,
  ...change,
})

const fail = (check: Check, now: number, failure: Failure) =>
  next(check, now, { step: "failed", failure })

/** For how long they have been doing what is asked. */
const heldFor = (check: Check, now: number) => now - (check.heldSince ?? now)

/** The time alone can end a check, also when the camera sends nothing anymore. */
export const wait = (check: Check, now: number): Check => {
  if (check.step === "passed" || check.step === "failed") return check
  // Before the first step is done, people may still be looking for light.
  if (check.step !== "closer" && now - check.seenAt > LIMITS.unseen) {
    return fail(check, now, check.tooClose ? "tooClose" : "notSeen")
  }
  if (now - check.stepSince > LIMITS[check.step]) {
    if (check.tooClose) return fail(check, now, "tooClose")
    return fail(check, now, check.step === "moving" ? "noMove" : "notSeen")
  }
  const lost = now - check.seenAt > LIMITS.lost
  return lost === check.lost ? check : { ...check, lost }
}

export const see = (before: Check, look: Look, now: number): Check => {
  const check = wait(before, now)
  if (isOver(check)) return check
  if (look.faces !== 1) {
    const crowdSince = look.faces === 0 ? null : (check.crowdSince ?? now)
    if (crowdSince !== null && now - crowdSince > LIMITS.crowd) return fail(check, now, "notAlone")
    // Whatever they were doing has to start again.
    return {
      ...check,
      ...(look.faces > 1 && { seenAt: now, lost: false, tooClose: false }),
      crowdSince,
      heldSince: null,
      ready: false,
      blinks: 0,
      shutSince: null,
    }
  }
  const tooClose = isTooClose(check, look)
  const seen = { ...check, seenAt: now, crowdSince: null, lost: false, tooClose }
  // They are asked to move back, so the move has to start again after that.
  if (tooClose) return { ...seen, heldSince: null, ready: false, blinks: 0, shutSince: null }
  if (check.step === "closer") {
    if (!isInPlace(look)) return { ...seen, heldSince: null }
    const held = { ...seen, heldSince: check.heldSince ?? now }
    return heldFor(held, now) >= LIMITS.hold ? next(held, now, { step: "ahead" }) : held
  }
  if (look.size < STILL_THERE) return { ...check, crowdSince: null, heldSince: null, tooClose }
  return check.step === "ahead" ? lookAhead(seen, look, now) : move(seen, look, now)
}

const lookAhead = (check: Check, look: Look, now: number): Check => {
  // Many people hold the phone low, so looking at it is not exactly 0.
  const straight = Math.abs(look.turn) < 12 && Math.abs(look.tilt) < 20
  if (!straight) return { ...check, heldSince: null }
  const held = { ...check, heldSince: check.heldSince ?? now }
  if (heldFor(held, now) < LIMITS.holdAhead) return held
  return next(held, now, { step: "moving", rest: { turn: look.turn, tilt: look.tilt } })
}

const move = (check: Check, look: Look, now: number): Check => {
  const wanted = check.moves[check.done]
  if (wanted === undefined) return next(check, now, { step: "passed" })
  const turn = look.turn - check.rest.turn
  const tilt = look.tilt - check.rest.tilt
  const atRest = Math.abs(turn) < 12 && Math.abs(tilt) < 7

  if (!check.ready) {
    // Someone who smiles all the time has to stop first, or anyone could pass.
    const started =
      (wanted === "smile" && (look.smile ?? 1) > SMILE.off) ||
      (wanted === "blink" && (look.eyes ?? 0) < EYES.open)
    return atRest && !started ? { ...check, ready: true } : check
  }

  // Eyes that look down seem shut, so blinks only count at rest.
  if (wanted === "blink") return atRest ? blink(check, look, now) : check

  const doing = {
    left: turn > TURNED,
    right: turn < -TURNED,
    up: tilt > TILTED,
    down: tilt < -TILTED,
    smile: (look.smile ?? 0) > SMILE.on && Math.abs(turn) < 12,
  }
  if (!doing[wanted]) {
    const wrongWay = (wanted === "left" && doing.right) || (wanted === "right" && doing.left)
    return { ...check, heldSince: null, wrongWay: check.wrongWay || wrongWay }
  }
  const held = { ...check, heldSince: check.heldSince ?? now }
  return heldFor(held, now) >= LIMITS.hold ? moveDone(held, now) : held
}

const blink = (check: Check, look: Look, now: number): Check => {
  if (look.eyes === null) return check
  if (look.eyes < EYES.shut) return { ...check, shutSince: check.shutSince ?? now }
  if (look.eyes < EYES.open || check.shutSince === null) return check
  const blinks = check.blinks + (now - check.shutSince <= LIMITS.blink ? 1 : 0)
  return blinks >= 2 ? moveDone(check, now) : { ...check, blinks, shutSince: null }
}

const moveDone = (check: Check, now: number): Check => {
  const done = check.done + 1
  return next(check, now, { done, step: done === check.moves.length ? "passed" : "moving" })
}
