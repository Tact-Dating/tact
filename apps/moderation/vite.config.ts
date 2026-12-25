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
      "/moderation/rpc": server,
      "/photos": server,
      "/videos": server,
      "/chats": server,
      "/kept-chats": server,
    },
  },
})
