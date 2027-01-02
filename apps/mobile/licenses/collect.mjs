// Writes src/licenses/licenses.json, the texts behind "Licenses" in the settings. Run it when a
// package was added or updated:
//
//   cd apps/mobile
//   npx expo export --platform ios --platform android --no-bytecode --source-maps --output-dir /tmp/app
//   node licenses/collect.mjs /tmp/app
//
// A source map names every package whose code is really in the app, so the tools that only build it
// stay out. Autolinking adds the ones with native code. What neither of them knows is in `by-hand`:
// a file for each, with the names in the first line and the license after an empty one.
import { execFileSync } from "node:child_process"
import { existsSync, globSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

const here = import.meta.dirname
const mobile = dirname(here)
const root = resolve(mobile, "../..")
const [exported] = process.argv.slice(2)
if (exported === undefined) throw new Error("Say where the exported app is")

/** They are only in builds for ourselves, or ours. */
const isLeftOut = (name) =>
  /^(expo-dev-.*|@expo\/(cli|log-box)|expo-manifests|expo-updates-interface|expo-json-utils)$/.test(
    name,
  ) || existsSync(join(mobile, "modules", name))

/** Published without the license of the repository they are from. */
const SAME_AS = [
  [/^(expo|expo-.*|@expo\/.*|unimodules-app-loader)$/, "expo"],
  [/^@react-native\//, "react-native"],
  [/^nitro-core$/, "react-native-nitro-modules"],
]

const fileIn = (folder) => {
  const file = readdirSync(folder).find((name) => /^(licen[sc]e|copying)/i.test(name))
  return file === undefined ? null : readFileSync(join(folder, file), "utf8")
}

const folders = new Map()
const add = (folder) => {
  const { name } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"))
  if (!isLeftOut(name) && !folders.has(name)) folders.set(name, folder)
}

const sourcesOf = (map) => map.sources ?? map.sections.flatMap((section) => sourcesOf(section.map))
const maps = globSync("**/*.map", { cwd: exported })
if (maps.length === 0) throw new Error("There are no source maps in that folder")
for (const file of maps) {
  for (const source of sourcesOf(JSON.parse(readFileSync(join(exported, file), "utf8")))) {
    const found = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(source)?.[1]
    if (found === undefined) continue
    const folder = found.startsWith(root) ? found : join(root, found)
    if (existsSync(join(folder, "package.json"))) add(folder)
  }
}
for (const platform of ["ios", "android"]) {
  const args = ["expo-modules-autolinking", "resolve", "-p", platform, "--json"]
  const found = execFileSync("npx", args, { cwd: mobile, encoding: "utf8" })
  for (const { packageName } of JSON.parse(found).modules) {
    const folder = [mobile, root]
      .map((from) => join(from, "node_modules", packageName))
      .find((from) => existsSync(from))
    if (folder !== undefined) add(folder)
  }
}

const byHand = readdirSync(join(here, "by-hand")).map((file) => {
  const [names, ...text] = readFileSync(join(here, "by-hand", file), "utf8").split("\n")
  return { names: names.split(", "), text: text.join("\n") }
})
const isByHand = (name) => byHand.some(({ names }) => names.includes(name))

const byText = new Map()
const note = (names, text) => {
  const clean = text.replaceAll("\r", "").trim()
  byText.set(clean, [...(byText.get(clean) ?? []), ...names])
}
const missing = []
for (const [name, folder] of folders) {
  const other = SAME_AS.find(([pattern]) => pattern.test(name))?.[1]
  const from = other === undefined ? null : join(root, "node_modules", other)
  const text = fileIn(folder) ?? (from === null ? null : fileIn(from))
  if (isByHand(name)) continue
  if (text === null) missing.push(name)
  else note([name], text)
}
for (const { names, text } of byHand) note(names, text)
if (missing.length > 0) throw new Error(`No license found for ${missing.join(", ")}`)

const all = [...byText].map(([text, names]) => ({ names: [...new Set(names)].sort(), text }))
all.sort((a, b) => a.names[0].localeCompare(b.names[0]))
writeFileSync(join(mobile, "src/licenses/licenses.json"), `${JSON.stringify(all, null, 2)}\n`)
console.log(`${all.length} texts for ${all.flatMap(({ names }) => names).length} names`)
