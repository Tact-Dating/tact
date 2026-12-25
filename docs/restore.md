# Getting lost data back

Nobody has gone through these steps on a real database yet. Do that once on the test server before the
first release, and correct whatever is different.

## What can be brought back

| What                                      | How far back                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Accounts, profiles, matches, reports (D1) | Any minute of the last 30 days, or 7 on Cloudflare's free plan                                             |
| Chats (Durable Objects)                   | Cloudflare keeps 30 days, but only code inside the object can go back. We have none, so count them as gone |
| Photos, videos and voice messages (R2)    | R2 keeps no old versions, so what is deleted is gone. The bucket itself can't be deleted by a deploy       |
| `TACT_AUTH_SECRET`, `TACT_CHAT_COPY_KEYS` | Not at all. GitHub never shows a secret again                                                              |

Keep a second copy of both secrets in a password manager. Another `TACT_AUTH_SECRET` signs everyone out, and bans and
resting logins no longer find the people they are about. Without its key, nobody can open a copy of an ended chat
or a deleted profile again.

Never delete the database, or the Workers `tact-eu-api-...` and `tact-eu-state`. Alchemy refuses to delete the first
two of the real server. The dashboard doesn't.

## Some rows are gone or wrong

This is the usual case: a mistake in a migration or in the code. The database visits the past for a moment and comes
back, so nobody loses what happened since then. Deleted accounts, blocks and withdrawn consents stay as they are.

1. Stop the cause first. Deploy the fix, or the version from before.
2. In Cloudflare's dashboard, turn off the address of `tact-eu-api-prod-...`. Someone who opened a chat while the database
   is in the past could lose it, because the chat finds no account for a person who joined later. Start right after
   the hourly clean-up (minute 17), so that it doesn't run in between.
3. Find the name of the database, `tact-eu-database-prod-...`: `pnpm dlx wrangler d1 list`
4. Go back to the minute before the mistake, in UTC. The answer holds the bookmark of now. **Write it down.**
   `pnpm dlx wrangler d1 time-travel restore <name> --timestamp=2027-01-31T12:00:00Z`
5. Make a copy of the past: `pnpm dlx wrangler d1 export <name> --remote --output=past.sql`
6. Return to now: `pnpm dlx wrangler d1 time-travel restore <name> --bookmark=<the one from step 4>`
7. Turn the address on again.
8. Take the rows that are missing from `past.sql`, and write them back. Leave out everyone who has no row in `user`
   today: they deleted their account, and it has to stay deleted.
9. Delete `past.sql`. It holds everything that people told us in confidence, so it never leaves that one computer.

## The whole database is unusable

1. Turn off the address of the server, as above. Look up the bookmark of now and write it down: `pnpm dlx wrangler d1 time-travel info <name>`
2. If it still works, make a copy: `pnpm dlx wrangler d1 export <name> --remote --output=before.sql`
3. Go back: `pnpm dlx wrangler d1 time-travel restore <name> --timestamp=<the last good minute>`
4. The past brings back what people wanted gone. From `before.sql`, do these again before Tact opens: the rows of
   `chat_copies` and `profile_copies`, deleted accounts, blocks, withdrawn consents, reports and what moderators
   decided. Start with the copies, and before minute 17: the hourly clean-up goes on, and deletes old copies that no
   row holds for a case.
5. Without a copy, nobody knows who deleted their account since then. Tell people what happened. Ask the authority within
   72 hours whether it counts as a breach.
6. Turn the address on again, and look at `/health/clean-up` an hour later.

## The wrong version is online

Merge a change that takes it back, and deploy again. A migration isn't taken back by that: write a new one.
