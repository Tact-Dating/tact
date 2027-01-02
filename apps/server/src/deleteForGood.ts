import type { UserId } from "@tact/api"
import { Effect } from "effect"
import { Accounts } from "./accounts/Accounts.ts"
import { ChatsOf } from "./chat/ChatsOf.ts"
import { Photos } from "./profiles/Photos.ts"
import { ProfileCopies } from "./profiles/ProfileCopies.ts"

/** Deletes an account because its owner wants that, in the app or by email. */
export const makeDeleteForGood = Effect.gen(function* () {
  const accounts = yield* Accounts
  const profileCopies = yield* ProfileCopies
  const photos = yield* Photos
  const chatsOf = yield* ChatsOf
  return (id: UserId) =>
    profileCopies
      .keep(id)
      .pipe(
        Effect.andThen(accounts.deleteAccount(id)),
        Effect.andThen(photos.deleteFiles(id)),
        Effect.andThen(chatsOf.leave(id)),
      )
})
