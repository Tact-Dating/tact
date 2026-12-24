import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Two of them run a whole server. When one stops, the other's database
    // connection can drop, so files take turns.
    fileParallelism: false,
    // GitHub's computers are sometimes three times slower than usual.
    testTimeout: 20_000,
    // One second is the default, and a busy computer needs more to answer a flood.
    expect: { poll: { timeout: 10_000 } },
  },
})
