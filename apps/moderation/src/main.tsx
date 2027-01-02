import { RegistryProvider } from "@effect/atom-react"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App.tsx"
import { Lock } from "./Lock.tsx"
import "./style.css"

const root = document.getElementById("root")
if (root) {
  // The lock stands around everything the page has loaded, so that this goes when it locks.
  const page = (
    <RegistryProvider>
      <App />
    </RegistryProvider>
  )
  createRoot(root).render(
    <StrictMode>
      {/* Nobody signs in on a developer's computer, so nothing could be locked there. */}
      {import.meta.env.DEV ? page : <Lock>{page}</Lock>}
    </StrictMode>,
  )
}
