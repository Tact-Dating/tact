import { TEST_MODERATOR_KEY } from "@tact/api/dev"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const server = "http://localhost:1337"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 1338,
    strictPort: true,
    // Online, the page's own Worker passes these on. See src/worker.ts.
    proxy: {
      // Nobody signs in on a developer's computer.
      "/moderation/rpc": {
        target: server,
        headers: { authorization: `Bearer ${TEST_MODERATOR_KEY}` },
      },
      "/photos": server,
      "/videos": server,
      "/chats": server,
      "/kept/": server,
    },
  },
})
