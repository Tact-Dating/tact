import { ChatCommand, ChatEvent, InboxEvent, TactRpcs } from "@tact/api"
import { type JsonSchema, Schema } from "effect"

type Part = JsonSchema.JsonSchema
type Shape = Pick<JsonSchema.Document<"draft-2020-12">, "schema" | "definitions">

/** Everything that an app and the server say to each other, as JSON Schema. */
export interface Calls {
  /** What the app sends: the payload of each call, and what it says in a chat. */
  readonly asks: Readonly<Record<string, Shape>>
  readonly answers: Readonly<Record<string, Shape>>
  /** What the server says by itself. Apps skip the kinds that they don't know. */
  readonly events: Readonly<Record<string, Shape>>
}

const shapeOf = (schema: Schema.Constraint): Shape => {
  const { schema: shape, definitions } = Schema.toJsonSchemaDocument(schema)
  return { schema: shape, definitions }
}

/** Each kind by itself, because an app skips only the ones that it doesn't know. */
const kindsOf = (name: string, event: { readonly members: ReadonlyArray<Schema.Constraint> }) =>
  event.members.map((member) => {
    const shape = shapeOf(member)
    return [`${name} ${tagOf(shape)}`, shape] as const
  })

const tagOf = ({ schema }: Shape) =>
  (schema.properties as { _tag: { enum: ReadonlyArray<string> } })._tag.enum[0]

export const callsNow = (): Calls => {
  const calls = [...TactRpcs.requests.values()]
  return {
    asks: Object.fromEntries([
      ...calls.map((call) => [call._tag, shapeOf(call.payloadSchema)]),
      ...kindsOf("Chat", ChatCommand),
    ]),
    answers: Object.fromEntries(
      calls.flatMap((call) => [
        [call._tag, shapeOf(call.successSchema)],
        [`${call._tag} refused`, shapeOf(call.errorSchema)],
      ]),
    ),
    events: Object.fromEntries([...kindsOf("Chat", ChatEvent), ...kindsOf("Inbox", InboxEvent)]),
  }
}

/** Phones keep the answer to "SignIn". Who can't be read after an update is signed out. */
const keptSession = (old: Calls, now: Calls) =>
  old.answers.SignIn && now.answers.SignIn
    ? misfits(old.answers.SignIn, now.answers.SignIn, "SignIn, kept on the phone")
    : []

/** What an app from the time of `old` could no longer do with the server of `now`. */
export const problems = (old: Calls, now: Calls): ReadonlyArray<string> => [
  ...Object.entries(old.asks).flatMap(([name, sent]) =>
    now.asks[name] ? misfits(sent, now.asks[name], `${name}, sent`) : [`${name} is gone`],
  ),
  ...Object.entries(old.answers).flatMap(([name, read]) =>
    now.answers[name] ? misfits(now.answers[name], read, `${name}, answered`) : [],
  ),
  ...Object.entries(old.events).flatMap(([name, read]) =>
    now.events[name] ? misfits(now.events[name], read, `${name}, told`) : [`${name} is gone`],
  ),
  ...keptSession(old, now),
]

const LOWEST = ["minimum", "minLength", "minItems"]
const HIGHEST = ["maximum", "maxLength", "maxItems"]
/** Nothing to compare: extra properties are always left out, and names don't matter. */
const IGNORED = ["additionalProperties", "description", "title", "$ref"]
const HANDLED = ["type", "enum", "anyOf", "not", "properties", "required", "items"]

/**
 * Where something that is written as `from` can't be read as `to`. It is careful: what it
 * can't compare counts as a misfit. Rules that are plain functions aren't in a JSON Schema,
 * so it doesn't see those.
 */
const misfits = (from: Shape, to: Shape, at: string): ReadonlyArray<string> => {
  const seen = new Set<string>()

  const compare = (a: Part, b: Part, path: string): ReadonlyArray<string> => {
    if (a.$ref !== undefined || b.$ref !== undefined) {
      const pair = `${a.$ref} ${b.$ref} ${path.length > 400}`
      if (a.$ref !== undefined && b.$ref !== undefined) {
        if (seen.has(pair)) return []
        seen.add(pair)
      }
      return compare(follow(a, from), follow(b, to), path)
    }
    if (isNever(a)) return []
    if (isNever(b)) return [`${path}: nothing was expected here`]
    if (Array.isArray(a.anyOf)) {
      return a.anyOf.flatMap((one: Part) => compare(one, b, path))
    }
    if (Array.isArray(b.anyOf)) {
      const tries = b.anyOf.map((one: Part) => compare(a, one, path))
      return tries.reduce((best, next) => (next.length < best.length ? next : best))
    }
    return [
      ...compareTypes(a, b, path),
      ...compareRules(a, b, path),
      ...compareProperties(a, b, path),
      ...(b.items === undefined ? [] : compare(partOf(a.items), partOf(b.items), `${path}[]`)),
    ]
  }

  const compareProperties = (a: Part, b: Part, path: string) => {
    const has = partsOf(a.properties)
    const needs = partsOf(b.properties)
    const always = listOf(a.required)
    return [
      ...listOf(b.required)
        .filter((name) => !always.includes(name))
        .map((name) => `${path}.${name}: can be missing`),
      ...Object.keys(needs).flatMap((name) =>
        has[name] ? compare(has[name], partOf(needs[name]), `${path}.${name}`) : [],
      ),
    ]
  }

  return compare(from.schema, to.schema, at)
}

const compareTypes = (a: Part, b: Part, path: string) => {
  const sameType =
    b.type === undefined || a.type === b.type || (a.type === "integer" && b.type === "number")
  if (!sameType) return [`${path}: ${a.type ?? "anything"} instead of ${b.type}`]
  if (!Array.isArray(b.enum)) return []
  if (!Array.isArray(a.enum)) return [`${path}: any ${a.type}, not only known ones`]
  const known: ReadonlyArray<unknown> = b.enum
  return a.enum.filter((one) => !known.includes(one)).map((one) => `${path}: unknown "${one}"`)
}

const compareRules = (a: Part, b: Part, path: string) =>
  Object.entries(b).flatMap(([rule, limit]) => {
    if (HANDLED.includes(rule) || IGNORED.includes(rule)) return []
    const own = a[rule]
    const fits =
      own === limit ||
      (typeof own === "number" &&
        typeof limit === "number" &&
        ((LOWEST.includes(rule) && own >= limit) || (HIGHEST.includes(rule) && own <= limit)))
    return fits ? [] : [`${path}: ${rule} ${own ?? "not given"} instead of ${limit}`]
  })

const follow = (part: Part, { definitions }: Shape): Part =>
  typeof part.$ref === "string"
    ? partOf(definitions[part.$ref.replace("#/$defs/", "").replace("#/definitions/", "")])
    : part

const isNever = (part: Part) => part.not !== undefined && Object.keys(partOf(part.not)).length === 0
const partOf = (value: unknown): Part =>
  typeof value === "object" && value !== null ? (value as Part) : {}
const partsOf = (value: unknown) => partOf(value) as Readonly<Record<string, Part>>
const listOf = (value: unknown): ReadonlyArray<string> => (Array.isArray(value) ? value : [])
