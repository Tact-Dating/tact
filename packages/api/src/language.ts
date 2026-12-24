import { Schema } from "effect"

/** The languages of the app and of the texts we send, in the order people see them. */
export const Language = Schema.Literals(["pl", "en", "uk", "ru", "de", "es"])
export type Language = typeof Language.Type
