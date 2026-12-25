// Turns the drawings in this folder into the pictures that the app shows. Run it after a
// change to one of them: `node apps/mobile/drawings/draw.mjs`. It needs Playwright with
// Chromium, which is not one of the project's packages.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"

const { chromium } = createRequire(import.meta.url)("playwright")
const here = new URL("./", import.meta.url)
const assets = new URL("../assets/", import.meta.url)

const browser = await chromium.launch()
const page = await browser.newPage()

/** Runs in the browser. `change` is for the few icons that are not simply the drawing. */
const paint = async ({ svg, width, height, type, change }) => {
  const image = new Image()
  const sized = svg.replace("<svg ", `<svg width="${width}" height="${height}" `)
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`
  await image.decode()
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { alpha: change !== "opaque" })
  if (change === "gray") context.filter = "grayscale(1) contrast(1.1) brightness(0.8)"
  if (change === "circle") {
    context.arc(width / 2, height / 2, width / 3, 0, 7)
    context.clip()
  }
  context.drawImage(image, 0, 0, width, height)
  if (change === "oneColor") {
    // Phones color it themselves and look only at how solid it is: dark parts are the most.
    const pixels = context.getImageData(0, 0, width, height)
    const { data } = pixels
    for (let at = 0; at < data.length; at += 4) {
      const light = (data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11) / 255
      data[at + 3] *= Math.min(1, 1.25 - light)
      data.fill(255, at, at + 3)
    }
    context.putImageData(pixels, 0, 0)
  }
  return canvas.toDataURL(type, 0.86)
}

/** `cut` shows only a part of the drawing. It is another viewBox. */
const draw = async (from, to, width, change, cut) => {
  const whole = readFileSync(new URL(from, here), "utf8")
  const svg = cut ? whole.replace(/viewBox="[^"]*"/, `viewBox="${cut}"`) : whole
  const [, , , w, h] = /viewBox="(\S+) (\S+) (\S+) (\S+)"/.exec(svg)
  const height = Math.round((width * h) / w)
  const type = to.endsWith(".webp") ? "image/webp" : "image/png"
  const url = await page.evaluate(paint, { svg, width, height, type, change })
  writeFileSync(new URL(to, assets), Buffer.from(url.slice(url.indexOf(",") + 1), "base64"))
}

/** All drawings of a folder, sharp on phones with three pixels to a point. */
const drawAll = async (folder, points) => {
  mkdirSync(new URL(`${folder}/`, assets), { recursive: true })
  for (const file of readdirSync(new URL(`${folder}/`, here))) {
    await draw(`${folder}/${file}`, `${folder}/${file.replace(".svg", "@3x.webp")}`, points * 3)
  }
}

await drawAll("scenes", 390)
await drawAll("stickers", 84)
await draw("app/wordmark.svg", "wordmark@3x.png", 243 * 3)
await draw("app/splash.svg", "splash.png", 1170, "opaque")
await draw("app/icon.svg", "icon.png", 1024, "opaque")
await draw("app/icon-dark.svg", "icon-dark.png", 1024, "opaque")
await draw("app/icon.svg", "icon-tinted.png", 1024, "gray")
await draw("app/icon-android.svg", "icon-android.png", 1024)
await draw("app/icon-android-back.svg", "icon-android-back.png", 1024, "opaque")
await draw("app/icon-android.svg", "icon-android-one-color.png", 1024, "oneColor")
// The couple without the ground, or it would be a white box at this size.
await draw("app/icon-android.svg", "icon-notification.png", 96, "oneColor", "66 44 188 188")
await draw("app/splash-android.svg", "splash-android.png", 1152, "circle")

await browser.close()
