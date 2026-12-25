import { Effect, Schema } from "effect"

const Tagged = Schema.fromJsonString(Schema.Struct({ _tag: Schema.String }))

/**
 * Reads what a live connection sends. A newer server can say things that this app doesn't
 * know. Those are null, and the rest goes on. Without the `first` one there is nothing to
 * show, so not being able to read that is still a failure.
 */
export const readEvent = <S extends Schema.Decoder<{ readonly _tag: string }>>(
  schema: S,
  first: S["Type"]["_tag"],
) => {
  const decode = Schema.decodeUnknownEffect(schema)
  const tagOf = Schema.decodeUnknownEffect(Tagged)
  return (data: unknown) =>
    Effect.catch(decode(data), (error) =>
      Effect.flatMap(tagOf(data), ({ _tag }) =>
        _tag === first
          ? Effect.fail(error)
          : Effect.as(Effect.logWarning(`This app is too old for "${_tag}"`), null),
      ),
    )
}
