import { createHash } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, extname, join } from "node:path"
import { folderOf, page } from "./page.ts"
import { languages } from "./texts/all.ts"

const ROOT = join(import.meta.dirname, "..")
const require = createRequire(import.meta.url)

/** What Cloudflare sends with every file. The page loads nothing from anyone else. */
const HEADERS = `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
/files/*
  Cache-Control: public, max-age=31536000, immutable
`

/** Writes the whole site into `out`, which is emptied first. */
export const build = async (out: string, address?: string) => {
  await rm(out, { recursive: true, force: true })
  await mkdir(join(out, "files"), { recursive: true })

  /** Browsers may keep these for good, so a change needs a new name. */
  const add = async (name: string, content: string | Buffer) => {
    const end = extname(name)
    const hash = createHash("sha256").update(content).digest("hex").slice(0, 10)
    const path = `files/${name.slice(0, -end.length)}-${hash}${end}`
    await writeFile(join(out, path), content)
    return path
  }
  const addFrom = async (name: string, folder: string) =>
    add(name, await readFile(join(ROOT, folder, name)))

  /** The fonts come with us, because Google's server would learn who visits. */
  const fontStyles = async (sheet: string) => {
    const file = require.resolve(sheet)
    let styles = (await readFile(file, "utf8")).replace(
      /,\s*url\([^)]+\.woff\) format\('woff'\)/g,
      "",
    )
    for (const [, path = ""] of styles.matchAll(/url\(([^)]+)\)/g)) {
      const added = await add(
        path.split("/").at(-1) ?? "",
        await readFile(join(dirname(file), path)),
      )
      styles = styles.replace(path, added.replace("files/", ""))
    }
    return styles
  }

  const styles = [
    await fontStyles("@fontsource/spectral/400.css"),
    await fontStyles("@fontsource-variable/onest/wght.css"),
    await readFile(join(ROOT, "src/site.css"), "utf8"),
  ].join("\n")
  const made = {
    styles: await add("site.css", styles),
    script: await addFrom("face.js", "src"),
    hands: await addFrom("hands.svg", "assets"),
    icon: await addFrom("icon.png", "assets"),
    picture: await addFrom("picture.png", "assets"),
    address: address?.replace(/\/+$/, ""),
  }

  for (const [language, texts] of languages) {
    await mkdir(join(out, folderOf(language)), { recursive: true })
    await writeFile(join(out, folderOf(language), "index.html"), page(language, texts, made))
  }
  await writeFile(join(out, "_headers"), HEADERS)
}

if (import.meta.main) await build(join(ROOT, "dist"), process.env.TACT_SITE_ADDRESS)
