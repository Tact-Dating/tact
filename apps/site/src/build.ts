import { createHash } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, extname, join } from "node:path"
import { SITE_ADDRESS } from "@tact/api"
import { LEGAL_LANGUAGES, LEGAL_PAGES } from "./legal.ts"
import {
  DRAWINGS,
  type Drawing,
  folderOf,
  INVITATION,
  invitationPage,
  legalPage,
  type Made,
  page,
} from "./page.ts"
import { languages } from "./texts/all.ts"

const ROOT = join(import.meta.dirname, "..")
const require = createRequire(import.meta.url)

/** Search engines should only learn about an address of our own, not about the free one. */
const isBorrowed = (address: string | undefined) => address?.endsWith(".workers.dev") === true

/** What Cloudflare sends with every file. The page loads nothing from anyone else. */
const headers = (address: string | undefined) => `/*
  Content-Security-Policy: default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff${isBorrowed(address) ? "\n  X-Robots-Tag: noindex" : ""}
/.well-known/*
  Content-Type: application/json
/files/*
  Cache-Control: public, max-age=31536000, immutable
`

/**
 * Tells phones that links to invitations belong to the app, so that it opens instead of the
 * page. Android looks at the key that the app is signed with. So far that is the one every new
 * Expo project has. A store needs a real one, and then its fingerprint belongs here.
 */
const ANDROID_KEY =
  "FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C"

const androidLinks = (app: string) => [
  {
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: app,
      sha256_cert_fingerprints: [ANDROID_KEY],
    },
  },
]

const iphoneLinks = (app: string, team: string) => ({
  applinks: {
    details: [
      {
        appIDs: [`${team}.${app}`],
        components: [`/${INVITATION}`, `/??/${INVITATION}`].map((path) => ({ "/": path })),
      },
    ],
  },
})

/** Writes the whole site into `out`, which is emptied first. */
export const build = async (
  out: string,
  address?: string,
  stores?: Made["stores"],
  team?: string,
) => {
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
    await fontStyles("@fontsource-variable/newsreader/opsz.css"),
    // Newsreader has no Cyrillic letters, so Ukrainian and Russian headings use this one.
    await fontStyles("@fontsource-variable/source-serif-4/opsz.css"),
    await fontStyles("@fontsource-variable/inter/wght.css"),
    await readFile(join(ROOT, "src/torn.css"), "utf8"),
    await readFile(join(ROOT, "src/site.css"), "utf8"),
  ].join("\n")
  const drawings = {} as Record<Drawing, string>
  for (const name of DRAWINGS) drawings[name] = await addFrom(`${name}.svg`, "assets")
  const made = {
    styles: await add("site.css", styles),
    drawings,
    icon: await addFrom("icon.png", "assets"),
    picture: await addFrom("picture.png", "assets"),
    script: await addFrom("invitation.js", "src"),
    stores,
    address: address?.replace(/\/+$/, ""),
  }

  for (const [language, texts] of languages) {
    await mkdir(join(out, folderOf(language)), { recursive: true })
    await writeFile(join(out, folderOf(language), "index.html"), page(language, texts, made))
    const invitation = join(out, folderOf(language), INVITATION)
    await mkdir(invitation, { recursive: true })
    await writeFile(join(invitation, "index.html"), invitationPage(language, texts, made))
  }
  for (const language of LEGAL_LANGUAGES) {
    const texts = languages.get(language)
    if (!texts) continue
    for (const at of LEGAL_PAGES) {
      const folder = join(out, folderOf(language), at)
      await mkdir(folder, { recursive: true })
      await writeFile(join(folder, "index.html"), legalPage(at, language, texts, made))
    }
  }
  const { expo } = JSON.parse(await readFile(join(ROOT, "../mobile/app.json"), "utf8"))
  const known = join(out, ".well-known")
  await mkdir(known)
  await writeFile(
    join(known, "assetlinks.json"),
    JSON.stringify(androidLinks(expo.android.package)),
  )
  if (team) {
    const links = iphoneLinks(expo.ios.bundleIdentifier, team)
    await writeFile(join(known, "apple-app-site-association"), JSON.stringify(links))
  }
  await writeFile(join(out, "_headers"), headers(made.address))
}

const { TACT_APP_STORE, TACT_GOOGLE_PLAY, TACT_APNS_TEAM_ID } = process.env
const stores =
  TACT_APP_STORE && TACT_GOOGLE_PLAY
    ? { iphone: TACT_APP_STORE, android: TACT_GOOGLE_PLAY }
    : undefined
if (import.meta.main) await build(join(ROOT, "dist"), SITE_ADDRESS, stores, TACT_APNS_TEAM_ID)
