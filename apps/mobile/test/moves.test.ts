import { assert, describe, it } from "vitest"
import { toLook } from "../src/face/look.ts"
import {
  begin,
  type Check,
  isInPlace,
  type Look,
  MOVES,
  type Move,
  pickMoves,
  see,
  wait,
} from "../src/face/moves.ts"

const REST: Look = {
  faces: 1,
  size: 0.7,
  offCenter: 0.05,
  turn: 2,
  tilt: -8,
  smile: 0.05,
  eyes: 0.95,
}
const NOBODY: Look = { ...REST, faces: 0, size: 0 }

const DOING: Record<Move, Partial<Look>> = {
  left: { turn: 35 },
  right: { turn: -33 },
  up: { tilt: 8 },
  down: { tilt: -22 },
  smile: { smile: 0.9 },
  blink: { eyes: 0.05 },
}

/** Someone in front of a camera that takes 20 pictures a second. */
const person = (moves: ReadonlyArray<Move>) => {
  let now = 1000
  let check: Check = begin(moves, now)
  const show = (look: Look, forMs: number) => {
    for (let passed = 0; passed < forMs; passed += 50) {
      now += 50
      check = see(check, look, now)
    }
    return check
  }
  const rest = (forMs = 200) => show(REST, forMs)
  const doMove = (move: Move) => {
    const moved = { ...REST, ...DOING[move] }
    if (move !== "blink") return show(moved, 400)
    for (let n = 0; n < 2; n++) {
      show(moved, 150)
      rest()
    }
    return check
  }
  return { show, rest, doMove, get: () => check, now: () => now }
}

/** Past the first two steps, ready for the first move. */
const started = (moves: ReadonlyArray<Move>) => {
  const someone = person(moves)
  someone.rest(1500)
  assert.strictEqual(someone.get().step, "moving")
  assert.strictEqual(someone.get().ready, true)
  return someone
}

describe("the face check", () => {
  it("asks for different moves in a different order", () => {
    const seen = new Set<string>()
    for (let n = 0; n < 200; n++) {
      const moves = pickMoves()
      assert.strictEqual(new Set(moves).size, 4)
      seen.add(moves.join())
    }
    assert.isAbove(seen.size, 50)
  })

  it("passes someone who follows along, whatever is asked", () => {
    for (const first of MOVES) {
      for (const second of MOVES) {
        const someone = started([first, second])
        someone.doMove(first)
        assert.strictEqual(someone.get().done, 1, first)
        someone.rest()
        assert.strictEqual(someone.doMove(second).step, "passed", `${first}, ${second}`)
      }
    }
  })

  it("wants the face near and in the middle first", () => {
    const someone = person(["left"])
    assert.strictEqual(someone.show({ ...REST, size: 0.3 }, 2000).step, "closer")
    assert.strictEqual(someone.show({ ...REST, offCenter: 0.3 }, 2000).step, "closer")
    assert.strictEqual(someone.rest(500).step, "ahead")
  })

  it("asks someone who is too close to move back, also once the camera lost them", () => {
    const someone = person(["left"])
    assert.deepInclude(someone.show({ ...REST, size: 0.95 }, 2000), {
      step: "closer",
      tooClose: true,
    })
    assert.deepInclude(someone.show(NOBODY, 2000), { step: "closer", tooClose: true })
    // Not at once, or the words would flicker.
    assert.isTrue(someone.show({ ...REST, size: 0.85 }, 200).tooClose)
    assert.isFalse(someone.show({ ...REST, size: 0.8 }, 200).tooClose)
    assert.strictEqual(someone.rest(500).step, "ahead")
  })

  it("does not say which way to go while there is no face", () => {
    const someone = person(["left"])
    assert.isFalse(someone.show(NOBODY, 500).lost)
    assert.deepInclude(someone.show(NOBODY, 1000), { lost: true, tooClose: false })
    assert.deepInclude(someone.show({ ...REST, size: 0.3 }, 100), { lost: false, tooClose: false })
  })

  it("counts no move while someone is too close, and says so when it ends", () => {
    const near = { ...REST, size: 1.1 }
    const someone = started(["left"])
    assert.strictEqual(someone.show({ ...near, ...DOING.left }, 1000).step, "moving")
    someone.rest()
    assert.strictEqual(someone.doMove("left").step, "passed")

    const gone = started(["left"])
    gone.show(near, 500)
    assert.strictEqual(gone.show(NOBODY, 3500).failure, "tooClose")
    assert.strictEqual(started(["left"]).show(near, 21_000).failure, "tooClose")
    assert.strictEqual(person(["left"]).show(near, 46_000).failure, "tooClose")
  })

  it("shows the outline until the face is there, and not for every small move after", () => {
    assert.isFalse(isInPlace({ ...REST, size: 0.5 }))
    assert.isTrue(isInPlace(REST))
    assert.isFalse(isInPlace({ ...REST, size: 0.95 }))
    assert.isTrue(isInPlace({ ...REST, size: 0.95 }, true))
    assert.isFalse(isInPlace({ ...REST, size: 1.1 }, true))
    assert.isTrue(isInPlace({ ...REST, size: 0.5, offCenter: 0.22 }, true))
    assert.isFalse(isInPlace({ ...REST, size: 0.4 }, true))
    assert.isFalse(isInPlace({ ...REST, offCenter: 0.3 }, true))
    assert.isFalse(isInPlace(NOBODY, true))
    assert.isFalse(isInPlace({ ...REST, faces: 2 }, true))
  })

  it("does not pass a photo, however it is held", () => {
    for (const move of MOVES) {
      const photo = started([move])
      assert.strictEqual(photo.rest(19_000).step, "moving", move)
      photo.rest(2000)
      assert.deepInclude(photo.get(), { step: "failed", failure: "noMove" }, move)
    }
  })

  it("does not pass someone who does something else", () => {
    for (const asked of MOVES) {
      for (const done of MOVES) {
        if (asked === done) continue
        const someone = started([asked])
        someone.doMove(done)
        assert.strictEqual(someone.rest().step, "moving", `${done} instead of ${asked}`)
      }
    }
  })

  it("does not count what was there before it was asked for", () => {
    const smiling = person(["smile"])
    const always = { ...REST, ...DOING.smile }
    smiling.show(always, 3000)
    assert.strictEqual(smiling.get().step, "moving")
    smiling.rest()
    assert.strictEqual(smiling.show(always, 400).step, "passed")

    const asleep = started(["blink"])
    asleep.show({ ...REST, eyes: 0.05 }, 2000)
    asleep.rest()
    assert.strictEqual(asleep.get().blinks, 0)
  })

  it("a glimpse is not enough", () => {
    const someone = started(["left"])
    someone.show({ ...REST, ...DOING.left }, 100)
    assert.strictEqual(someone.rest(500).done, 0)
  })

  it("tells left from right", () => {
    const someone = started(["left"])
    assert.strictEqual(someone.doMove("right").wrongWay, true)
    someone.rest()
    assert.strictEqual(someone.doMove("left").step, "passed")
  })

  it("ends when the face is gone, or is not the only one", () => {
    const gone = started(["left"])
    assert.strictEqual(gone.show(NOBODY, 2500).step, "moving")
    gone.rest()
    assert.strictEqual(gone.show(NOBODY, 2500).step, "moving")
    assert.strictEqual(gone.show(NOBODY, 1000).failure, "notSeen")

    const two = started(["left"])
    assert.strictEqual(two.show({ ...REST, ...DOING.left, faces: 2 }, 2500).step, "moving")
    assert.strictEqual(two.show({ ...REST, faces: 2 }, 1000).failure, "notAlone")
  })

  it("ends when the camera sends nothing anymore", () => {
    const someone = started(["left"])
    assert.strictEqual(wait(someone.get(), someone.now() + 2000).step, "moving")
    assert.strictEqual(wait(someone.get(), someone.now() + 4000).failure, "notSeen")
  })
})

describe("what ML Kit measures", () => {
  const face = {
    bounds: { x: 200, y: 240, width: 400, height: 440 },
    frameWidth: 1280,
    frameHeight: 720,
    yawAngle: 30,
    pitchAngle: 5,
    leftEyeOpenProbability: 0.1,
    rightEyeOpenProbability: 0.9,
  }

  it("becomes directions as the person feels them", () => {
    assert.strictEqual(toLook([face], false).turn, 30)
    assert.strictEqual(toLook([face], true).turn, -30)
    assert.strictEqual(toLook([face], true).tilt, 5)
  })

  it("does not depend on which side of the picture is up", () => {
    const { x, y, width, height } = face.bounds
    const upright = {
      ...face,
      bounds: { x: y, y: x, width: height, height: width },
      frameWidth: 720,
      frameHeight: 1280,
    }
    assert.deepStrictEqual(toLook([upright], true), toLook([face], true))
    assert.closeTo(toLook([face], true).size, 0.61, 0.01)
  })

  it("does not take a wink for a blink, or no answer for shut eyes", () => {
    assert.strictEqual(toLook([face], true).eyes, 0.9)
    assert.strictEqual(toLook([{ ...face, leftEyeOpenProbability: undefined }], true).eyes, null)
    assert.strictEqual(toLook([], true).faces, 0)
    assert.strictEqual(toLook([face, face], true).faces, 2)
  })
})
