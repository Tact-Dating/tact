import { existsSync } from "node:fs"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { APP_INVITATION, SITE_ADDRESS } from "@tact/api"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { blocksOf } from "../../mobile/src/legal/read.ts"
import { build } from "../src/build.ts"
import { html } from "../src/html.ts"
import { LEGAL, LEGAL_LANGUAGES, LEGAL_PAGES } from "../src/legal.ts"
import { folderOf, INVITATION } from "../src/page.ts"
import { languages } from "../src/texts/all.ts"

let out: string
beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), "tact-site-"))
  await build(out)
})
afterAll(() => rm(out, { recursive: true }))

const pageOf = (language: string) => join(folderOf(language), "index.html")
const invitationOf = (language: string) => join(folderOf(language), INVITATION, "index.html")
const addresses = (text: string) =>
  [...text.matchAll(/(?:href|src)="([^"]*)"|url\(([^#)][^)]*)\)/g)].map(
    (found) => found[1] ?? found[2] ?? "",
  )

describe.each([...languages.keys()])("the page in %s", (language) => {
  it("links only to files that are there", async () => {
    for (const page of [pageOf(language), invitationOf(language)]) {
      const links = addresses(await readFile(join(out, page), "utf8"))
      expect(links.length).toBeGreaterThan(languages.size)
      for (const link of links) {
        if (link === APP_INVITATION) continue
        const path = join(out, dirname(page), link)
        expect(existsSync(link.endsWith("/") ? join(path, "index.html") : path), link).toBe(true)
      }
    }
  })

  it("loads nothing from anyone else, and has no styles the server would refuse", async () => {
    for (const name of [pageOf(language), invitationOf(language)]) {
      const page = await readFile(join(out, name), "utf8")
      expect(page).not.toMatch(/https?:|\sstyle=|<style|undefined|\[object/)
    }
  })
})

describe.each(LEGAL_PAGES)("the page %s", (at) => {
  it.each(LEGAL_LANGUAGES)("is there in %s, with links that lead somewhere", async (language) => {
    const name = join(folderOf(language), at, "index.html")
    const page = await readFile(join(out, name), "utf8")
    expect(page).not.toMatch(/\sstyle=|<style|<script|undefined|\[object|\*\*/)
    expect(page).not.toMatch(/src="(?:https?:)?\/\//)
    expect(page).toContain("mailto:contact@makedir.site")
    for (const link of addresses(page)) {
      if (/^(https:\/\/|mailto:)/.test(link)) continue
      const path = join(out, dirname(name), link)
      expect(existsSync(link.endsWith("/") ? join(path, "index.html") : path), link).toBe(true)
    }
  })

  it("has the same parts in both languages", () => {
    const kinds = (text: string) => blocksOf(text).map(({ kind }) => kind)
    expect(kinds(LEGAL[at].pl)).toEqual(kinds(LEGAL[at].en))
  })
})

it("brings its own fonts", async () => {
  const page = await readFile(join(out, "index.html"), "utf8")
  const sheet = page.match(/href="(files\/site-[^"]+)"/)?.[1] ?? ""
  const files = addresses(await readFile(join(out, sheet), "utf8"))
  expect(files.length).toBeGreaterThan(5)
  for (const file of files) expect(existsSync(join(out, dirname(sheet), file)), file).toBe(true)
})

it("names other languages to search engines once it has an address", async () => {
  const there = await mkdtemp(join(tmpdir(), "tact-site-"))
  await build(there, "https://example.com/")
  const page = await readFile(join(there, "en/index.html"), "utf8")
  await rm(there, { recursive: true })
  expect(page).toContain('<link rel="canonical" href="https://example.com/en/">')
  expect(page).toContain('hreflang="pl" href="https://example.com/">')
})

it("sends people from an invitation to the stores once the app is there", async () => {
  const there = await mkdtemp(join(tmpdir(), "tact-site-"))
  const stores = { iphone: "https://example.com/iphone", android: "https://example.com/android" }
  await build(there, undefined, stores)
  const page = await readFile(join(there, "en/i/index.html"), "utf8")
  await rm(there, { recursive: true })
  for (const link of Object.values(stores)) expect(page).toContain(`href="${link}"`)
  expect(page).not.toContain("<button")
  expect(await readFile(join(out, "en/i/index.html"), "utf8")).toContain("<button")
})

it("escapes texts, and keeps single letters and dashes where they belong", () => {
  expect(html`<p>${'<b> & "w domu"'}</p>`.text).toBe("<p>&lt;b&gt; &amp; &quot;w domu&quot;</p>")
  expect(html`${"spotkanie w Warszawie"}`.text).toBe("spotkanie w\u00a0Warszawie")
  expect(html`${"Конец — тоже ответ"}`.text).toBe("Конец\u00a0— тоже ответ")
})

it("stays out of search engines as long as its address is only borrowed", async () => {
  const there = await mkdtemp(join(tmpdir(), "tact-site-"))
  await build(there, SITE_ADDRESS)
  expect(await readFile(join(there, "_headers"), "utf8")).toContain("X-Robots-Tag: noindex")
  await build(there, "https://example.com")
  expect(await readFile(join(there, "_headers"), "utf8")).not.toContain("noindex")
  await rm(there, { recursive: true })
})

it("names the app to phones, so that invitations open it", async () => {
  const there = await mkdtemp(join(tmpdir(), "tact-site-"))
  const read = async (name: string) =>
    JSON.parse(await readFile(join(there, ".well-known", name), "utf8"))
  await build(there, SITE_ADDRESS, undefined, "TEAM123456")
  const [android] = await read("assetlinks.json")
  expect(android.target.package_name).toMatch(/^dating\.tact/)
  const { applinks } = await read("apple-app-site-association")
  expect(applinks.details[0].appIDs[0]).toMatch(/^TEAM123456\.dating\.tact/)
  await rm(there, { recursive: true })
})
