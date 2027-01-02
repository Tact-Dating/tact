import { Schema } from "effect"
import type { UserId } from "./ids.ts"

/** How many diamonds each pack holds. The stores know the packs by the same names. */
export const PACKS = { diamonds3: 3, diamonds7: 7, diamonds15: 15 } as const

export const Pack = Schema.Literals(["diamonds3", "diamonds7", "diamonds15"])
export type Pack = typeof Pack.Type

/** What the phone sends after someone paid. The server decides what it is worth. */
export const Purchase = Schema.Union([
  /** Costs nothing. Only a server with the stand-in for the stores takes it. */
  Schema.TaggedStruct("StandIn", {
    /** Made by the phone, so that a purchase sent twice counts once. */
    id: Schema.String.check(Schema.isUUID()),
    pack: Pack,
  }),
  Schema.TaggedStruct("AppStore", {
    /** The record of the purchase, as Apple signed it on the phone. */
    signed: Schema.String.check(Schema.isMaxLength(20_000)),
  }),
  Schema.TaggedStruct("PlayStore", {
    /** What Google calls the purchase. The server asks Google about it. */
    token: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(2000)),
  }),
])
export type Purchase = typeof Purchase.Type

export class PurchaseRefused extends Schema.TaggedError<PurchaseRefused>()("PurchaseRefused", {
  reason: Schema.Literals([
    /** It may count later, so the phone keeps the purchase and sends it again. */
    "unavailable",
    /** The money went back, or the account that paid is gone. It will never count. */
    "void",
  ]),
}) {}

/**
 * What the stores keep with a purchase to say whose it is: the end of the person's id. So the
 * right account gets the diamonds, whoever is signed in when the purchase reaches the server.
 */
export const accountToken = (id: UserId) => id.slice(id.lastIndexOf("_") + 1)

export const Diamonds = Schema.Struct({
  balance: Schema.Int,
  /** What iPhones do. "standIn" gives diamonds away, for testing, on every phone. */
  shop: Schema.Literals(["closed", "standIn", "appStore"]),
  /** Whether Android phones can buy them in Google Play. */
  playStore: Schema.Boolean,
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
