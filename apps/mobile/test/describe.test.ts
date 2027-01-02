import { AppError } from "@tact/api"
import { Cause, Effect, Schema } from "effect"
import { expect, describe as group, it } from "vitest"
import { describe } from "../src/errors/describe.ts"

const withStack = (name: string, message: string, frames: string) =>
  Object.assign(new Error(message), { name, stack: `${name}: ${message}\n${frames}` })

const SECRET = "Meet me at Zielona 5"

group("what is told about an error", () => {
  it("is the kind and the places in the code, without where the app lies", () => {
    const error = withStack(
      "TypeError",
      "Cannot read property 'photo' of undefined",
      [
        "    at FeedPage (address at /data/app/dating.tact-x1/base.apk/index.android.bundle:1:2345)",
        "    at anonymous (http://localhost:8081/index.bundle?user=anna:12:3)",
        "    at forEach (native)",
        "    at http://localhost:8081/index.bundle:4:5",
      ].join("\n"),
    )
    expect(describe(error)).toEqual({
      kind: "TypeError",
      code: null,
      message: "Cannot read property of undefined",
      frames: ["FeedPage 1:2345", "anonymous 12:3", "forEach", "anonymous 4:5"],
    })
  })

  it("never has words that somebody wrote", () => {
    const errors = [
      withStack("Error", `Expected a number, got "${SECRET}"`, "    at save (a:1:2)"),
      withStack(
        "TypeError",
        `Cannot read property '${SECRET}' of undefined`,
        "    at save (a:1:2)",
      ),
      new TypeError("Cannot read property 'Zielona' of undefined"),
      new TypeError("Cannot read properties of undefined (reading 'Zielona')"),
      withStack("Error", `One\n    at ${SECRET} (a:3:4)\nTwo`, "    at save (a:1:2)"),
      withStack(SECRET, "Oh", "    at save (a:1:2)"),
      Object.assign(new Error("Oh"), { code: SECRET, stack: undefined }),
      SECRET,
      { message: SECRET },
      undefined,
    ]
    for (const error of errors) {
      const described = describe(error)
      expect(described).not.toBeNull()
      expect(JSON.stringify(described)).not.toMatch(/Zielona|Meet/)
    }
  })

  it("is nothing when only the connection was missing", () => {
    for (const error of [
      new TypeError("Network request failed"),
      Object.assign(new Error("Aborted"), { name: "AbortError" }),
      { _tag: "RpcClientError" },
    ])
      expect(describe(error)).toBeNull()
  })

  it("looks inside of what Effect wraps", async () => {
    const failed = Effect.tryPromise(() => Promise.reject(new RangeError("Invalid time value")))
    const exit = await Effect.runPromiseExit(failed)
    const error = exit._tag === "Failure" ? Cause.squash(exit.cause) : null
    expect(describe(error)).toMatchObject({ kind: "RangeError", message: "Invalid time value" })
  })

  it("always fits what the server takes", () => {
    const rest = { what: "A button failed", screen: "chat/[id]", version: "0.1.0", build: "" }
    const fits = Schema.is(AppError)
    for (const error of [new Error("Oh"), null, 5, withStack("A b", "x", "    at <é> (q)")])
      expect(fits({ ...rest, ...describe(error), platform: "ios", system: "27.2" })).toBe(true)
  })
})
