import { Schema, SchemaTransformation } from "effect"

type Names = Schema.Literals<ReadonlyArray<string>>

/** For lists in which a newer server may name something that this app doesn't know: it is left out. */
export const onlyKnown = <S extends Names>(names: S) =>
  Schema.Array(Schema.String).pipe(
    Schema.decodeTo(
      Schema.Array(names),
      SchemaTransformation.transform({
        decode: (all: ReadonlyArray<string>): ReadonlyArray<string> =>
          all.filter((name) => names.literals.includes(name)),
        encode: (all: ReadonlyArray<string>) => all,
      }),
    ),
  )

/** The same for one value: what this app doesn't know counts as `otherwise`. */
export const knownOr = <S extends Names>(names: S, otherwise: S["literals"][number]) =>
  Schema.String.pipe(
    Schema.decodeTo(
      names,
      SchemaTransformation.transform({
        decode: (name: string) => (names.literals.includes(name) ? name : otherwise),
        encode: (name: string) => name,
      }),
    ),
  )

/** The same where there can be none, and one that is not known counts as none. */
export const knownOrNull = <S extends Names>(names: S) =>
  Schema.NullOr(Schema.String).pipe(
    Schema.decodeTo(
      Schema.NullOr(names),
      SchemaTransformation.transform({
        decode: (name: string | null) =>
          name !== null && names.literals.includes(name) ? name : null,
        encode: (name: string | null) => name,
      }),
    ),
  )
