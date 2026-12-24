import { existsSync } from "node:fs"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { build } from "../src/build.ts"
import { html } from "../src/html.ts"
import { folderOf } from "../src/page.ts"
import { languages } from "../src/texts/all.ts"

let out: string
beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), "tact-site-"))
  await build(out)
})
afterAll(() => rm(out, { recursive: true }))

const pageOf = (language: string) => join(folderOf(language), "index.html")
const addresses = (text: string) =>
  [...text.matchAll(/(?:href|src)="([^"]*)"|url\(([^#)][^)]*)\)/g)].map(
    (found) => found[1] ?? found[2] ?? "",
  )

describe.each([...languages.keys()])("the page in %s", (language) => {
  it("links only to files that are there", async () => {
    const links = addresses(await readFile(join(out, pageOf(language)), "utf8"))
    expect(links.length).toBeGreaterThan(languages.size)
    for (const link of links) {
      const path = join(out, folderOf(language), link)
      expect(existsSync(link.endsWith("/") ? join(path, "index.html") : path), link).toBe(true)
    }
  })

  it("loads nothing from anyone else, and has no styles the server would refuse", async () => {
    const page = await readFile(join(out, pageOf(language)), "utf8")
    expect(page).not.toMatch(/https?:|\sstyle=|<style|undefined|\[object/)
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

it("escapes texts, and keeps single letters and dashes where they belong", () => {
  expect(html`<p>${'<b> & "w domu"'}</p>`.text).toBe("<p>&lt;b&gt; &amp; &quot;w domu&quot;</p>")
  expect(html`${"spotkanie w Warszawie"}`.text).toBe("spotkanie w\u00a0Warszawie")
  expect(html`${"Конец — тоже ответ"}`.text).toBe("Конец\u00a0— тоже ответ")
})
