import { readdirSync, readFileSync } from "node:fs"
import { APP_LEVEL, ChatPhoto, DateIdea, knownOrNull, OLDEST_LEVEL, onlyKnown } from "@tact/api"
import { Schema } from "effect"
import { expect, it } from "vitest"
import { type Calls, callsNow, problems } from "./calls.ts"

const levels = readdirSync(import.meta.dirname).flatMap((file) => {
  const level = Number(/^level-(\d+)\.json$/.exec(file)?.[1])
  return level >= OLDEST_LEVEL ? [level] : []
})

// Each one comes from a store release. Before the first, there is nothing to be careful about.
it("still talks to every app that people may have", () => {
  for (const level of levels) {
    const file = new URL(`level-${level}.json`, import.meta.url)
    const old = JSON.parse(readFileSync(file, "utf8")) as Calls
    expect(problems(old, callsNow()), `apps of level ${level}`).toEqual([])
  }
  expect(Math.max(OLDEST_LEVEL, ...levels)).toBeLessThanOrEqual(APP_LEVEL)
})

const shape = (schema: Schema.Constraint) => {
  const { schema: shape, definitions } = Schema.toJsonSchemaDocument(schema)
  return { schema: shape, definitions }
}
const answer = (schema: Schema.Constraint): Calls => ({
  asks: {},
  answers: { Get: shape(schema) },
  events: {},
})
const ask = (schema: Schema.Constraint): Calls => ({
  asks: { Set: shape(schema) },
  answers: {},
  events: {},
})
const { Struct, Int, Literals, NullOr, optionalKey } = Schema

it("finds what an old app can't read", () => {
  const old = Struct({ name: Schema.String, mood: Literals(["fine", "sad"]), age: NullOr(Int) })
  const read = (now: Schema.Constraint) => problems(answer(old), answer(now))
  expect(read(old)).toEqual([])
  expect(read(Struct({ ...old.fields, more: Schema.String }))).toEqual([])
  expect(read(Struct({ ...old.fields, age: Int, mood: Literals(["sad"]) }))).toEqual([])
  expect(read(Struct({ name: Schema.String, mood: old.fields.mood }))).toEqual([
    "Get, answered.age: can be missing",
  ])
  expect(read(Struct({ ...old.fields, name: NullOr(Schema.String) }))).toEqual([
    "Get, answered.name: null instead of string",
  ])
  expect(read(Struct({ ...old.fields, mood: Literals(["fine", "sad", "wild"]) }))).toEqual([
    'Get, answered.mood: unknown "wild"',
  ])
})

it("finds what a new server refuses from an old app", () => {
  const old = Struct({ note: Schema.String.check(Schema.isMaxLength(50)) })
  const send = (now: Schema.Constraint) => problems(ask(old), ask(now))
  expect(
    send(Struct({ note: Schema.String.check(Schema.isMaxLength(90)), more: optionalKey(Int) })),
  ).toEqual([])
  expect(send(Struct({ note: Schema.String.check(Schema.isMaxLength(20)) }))).toEqual([
    "Set, sent.note: maxLength 50 instead of 20",
  ])
  expect(send(Struct({ ...old.fields, more: Int }))).toEqual(["Set, sent.more: can be missing"])
  expect(problems(ask(old), { asks: {}, answers: {}, events: {} })).toEqual(["Set is gone"])
})

it("finds what would sign people out when they update", () => {
  const session = (schema: Schema.Constraint): Calls => ({
    asks: {},
    answers: { SignIn: shape(schema) },
    events: {},
  })
  const old = Struct({ token: Schema.String })
  const now = Struct({ ...old.fields, name: Schema.String })
  expect(problems(session(old), session(now))).toEqual([
    "SignIn, kept on the phone.name: can be missing",
  ])
})

it("fits itself, and names that old apps leave out don't count", () => {
  const now = callsNow()
  expect(problems(now, now)).toEqual([])
  expect(
    problems(answer(onlyKnown(Literals(["a"]))), answer(onlyKnown(Literals(["a", "b"])))),
  ).toEqual([])
})

it("reads names that it doesn't know", () => {
  expect(Schema.decodeUnknownSync(onlyKnown(Literals(["a", "b"])))(["b", "new"])).toEqual(["b"])
  const idea = Schema.decodeUnknownSync(knownOrNull(DateIdea))
  expect(["movie", "records", "a flight to the moon", null].map((name) => idea(name))).toEqual([
    "movie",
    "records",
    null,
    null,
  ])
  const photo = { state: "new", width: 1, height: 1, path: "/", blur: null }
  expect(Schema.decodeUnknownSync(ChatPhoto)(photo).state).toBe("checking")
})
