import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { extname, join, normalize } from "node:path"
import { build } from "./build.ts"

/** Shows the built site and builds it again each time a page is opened. */
const PORT = 4321
const OUT = join(import.meta.dirname, "../dist")
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
}

createServer(async (request, response) => {
  const path = normalize(new URL(request.url ?? "/", "http://localhost").pathname)
  const file = path.endsWith("/") ? `${path}index.html` : path
  try {
    if (file.endsWith(".html")) await build(OUT)
    const content = await readFile(join(OUT, file))
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "text/plain" }).end(content)
  } catch {
    response.writeHead(404).end("Not found")
  }
}).listen(PORT, "127.0.0.1", () => console.log(`http://localhost:${PORT}`))
