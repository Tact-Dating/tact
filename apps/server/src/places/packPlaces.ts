import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  writeFileSync,
} from "node:fs"
import { availableParallelism } from "node:os"
import { join } from "node:path"
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads"
import { gunzipSync } from "node:zlib"
import { type PlaceRow, pack, packTowns } from "./pack.ts"
import { type Entry, findIn, type Read, TOWNS } from "./placeFile.ts"

// node packPlaces.ts <folder from fetch.py> <folder for the files>
// It stops with an error if the search doesn't find what everybody knows.

/** One file, which can come in several parts. */
const packOne = (from: string, to: string, file: string) => {
  const rows = readdirSync(join(from, file)).flatMap((part) =>
    readFileSync(join(from, file, part), "utf8")
      .split("\n")
      .filter((line) => line !== "")
      .map((line): PlaceRow => JSON.parse(line)),
  )
  const { bytes, towns } = pack(rows)
  writeFileSync(join(to, file), bytes)
  return { towns, size: bytes.length, places: rows.length }
}

/** What has to be there, whatever changes in Overture's data. */
const KNOWN = [
  { text: "muzeum narodowe", latitude: 52.23, longitude: 21.01, name: /^Muzeum Narodowe/ },
  { text: "louvre", latitude: 48.86, longitude: 2.34, name: /Louvre/ },
  { text: "central park", latitude: 40.75, longitude: -73.98, name: /^Central Park/ },
  { text: "berlin", latitude: 52.23, longitude: 21.01, name: /^Berlin$/ },
]
const check = async (folder: string) => {
  const read: Read = async (file, [at, size]) => {
    const path = join(folder, file)
    if (!existsSync(path)) return null
    const bytes = Buffer.alloc(size)
    const opened = openSync(path, "r")
    readSync(opened, bytes, 0, size, at)
    closeSync(opened)
    return JSON.parse((bytes[0] === 0x1f ? gunzipSync(bytes) : bytes).toString())
  }
  for (const { text, name, ...near } of KNOWN) {
    const found = await findIn(read, text, near)
    if (!found.some((each) => name.test(each.name))) throw new Error(`"${text}" isn't found`)
  }
}

if (isMainThread) {
  const [from, to] = process.argv.slice(2)
  if (!from || !to) throw new Error("Say which folder, and where the files go")
  mkdirSync(to, { recursive: true })
  const waiting = readdirSync(from)
  const towns: Array<Entry> = []
  let size = 0
  let places = 0
  await Promise.all(
    Array.from({ length: availableParallelism() }, async () => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { from, to },
        resourceLimits: { maxOldGenerationSizeMb: 6000 },
      })
      for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
        const done = await new Promise<ReturnType<typeof packOne>>((resolve, reject) => {
          worker.removeAllListeners().once("message", resolve).once("error", reject)
          worker.postMessage(file)
        })
        towns.push(...done.towns)
        size += done.size
        places += done.places
      }
      await worker.terminate()
    }),
  )
  writeFileSync(join(to, TOWNS.file), packTowns(towns, TOWNS.patch))
  await check(to)
  console.log(`${places} places and ${towns.length} towns in ${size} bytes`)
} else {
  const { from, to } = workerData as { from: string; to: string }
  parentPort?.on("message", (file: string) => parentPort?.postMessage(packOne(from, to, file)))
}
