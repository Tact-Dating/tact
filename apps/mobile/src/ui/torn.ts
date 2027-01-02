/** The same edge each time for the same number, so that a note looks the same tomorrow. */
const random = (seed: number, at: number) => {
  const wave = Math.sin(seed * 127.1 + at * 311.7) * 43758.5453
  return wave - Math.floor(wave)
}

const round = (value: number) => Math.round(value * 10) / 10

/** About so many points between two teeth. */
const STEP = 13

const teeth = (length: number) => Math.max(2, Math.round(length / STEP))

/** A sheet of paper, `depth` torn away at most. A sheet that grows keeps its upper edge. */
export const tornSheet = (width: number, height: number, seed: number, depth = 4) => {
  const [across, down] = [teeth(width), teeth(height)]
  const off = (side: number, at: number) => random(seed + side * 17, at) * depth
  const points: Array<readonly [number, number]> = []
  for (let at = 0; at <= across; at++) points.push([(width * at) / across, off(1, at)])
  for (let at = 1; at < down; at++) points.push([width - off(2, at), (height * at) / down])
  for (let at = across; at >= 0; at--) points.push([(width * at) / across, height - off(3, at)])
  for (let at = down - 1; at > 0; at--) points.push([off(4, at), (height * at) / down])
  return `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}Z`
}

/** The upper edge of paper that goes on below. `lift` moves it up, for the light edge behind it. */
export const tornEdge = (width: number, height: number, seed: number, depth: number, lift = 0) => {
  const across = Math.max(2, Math.round(width / 9))
  const points = Array.from(
    { length: across + 1 },
    (_, at) => `${round((width * at) / across)} ${round(random(seed, at) * depth + lift)}`,
  )
  return `M${points.join("L")}L${width} ${height}L0 ${height}Z`
}

/** A round piece of paper with so many teeth, `depth` torn away at most. */
export const tornRound = (size: number, teeth: number, seed: number, depth: number) => {
  const points = Array.from({ length: teeth }, (_, at) => {
    const far = size / 2 - random(seed, at) * depth
    const angle = ((at + random(seed + 17, at) * 0.5) / teeth) * 2 * Math.PI
    return `${round(size / 2 + far * Math.cos(angle))} ${round(size / 2 + far * Math.sin(angle))}`
  })
  return `M${points.join("L")}Z`
}

/** Far hills: slow waves with a slightly torn edge. */
export const hill = (width: number, height: number, top: number, swing: number, from: number) => {
  const points: Array<string> = []
  // One step past the edge, or the last bit of a width that 8 doesn't divide stays open.
  for (let x = 0; x < width + 8; x += 8) {
    const wave = Math.sin(((x - from) / 460) * 2 * Math.PI) * swing
    points.push(`${x} ${round(top + wave + random(from, x) * 3)}`)
  }
  return `M${points.join("L")}L${width} ${height}L0 ${height}Z`
}
