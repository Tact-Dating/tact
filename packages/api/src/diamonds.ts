import { Schema } from "effect"

/** How many diamonds each pack holds. The stores will know the packs by the same names. */
export const PACKS = { diamonds5: 5, diamonds15: 15, diamonds40: 40 } as const

export const Pack = Schema.Literals(["diamonds5", "diamonds15", "diamonds40"])
export type Pack = typeof Pack.Type

/** What the phone sends after someone paid. The server decides what it is worth. */
export const Purchase = Schema.Union([
  /** Costs nothing. Only a server with the stand-in for the stores takes it. */
  Schema.TaggedStruct("StandIn", {
    /** Made by the phone, so that a purchase sent twice counts once. */
    id: Schema.String.check(Schema.isUUID()),
    pack: Pack,
  }),
])
export type Purchase = typeof Purchase.Type

export class PurchaseRefused extends Schema.TaggedError<PurchaseRefused>()("PurchaseRefused", {
  reason: Schema.Literals(["unavailable"]),
}) {}

export const Diamonds = Schema.Struct({
  balance: Schema.Int,
  /** "standIn" gives diamonds away, for testing. "closed" sells none. */
  shop: Schema.Literals(["closed", "standIn"]),
})
export type Diamonds = typeof Diamonds.Type

/** Nothing was sent, and no diamond is gone. */
export class NoteRefused extends Schema.TaggedError<NoteRefused>()("NoteRefused", {
  reason: Schema.Literals([
    "hidden",
    "noPhoto",
    "noDiamonds",
    /** They left, hid or already have a chat with this person. It isn't said which. */
    "notPossible",
    /** After missed dates they can't write to anyone for a while. */
    "quiet",
  ]),
}) {}
