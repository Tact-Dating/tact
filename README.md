# Tact

A dating app for iOS and Android. So far it holds the foundation: a server, an app, and one live
chat between two test users. The chat deletes itself after 24 hours unless both people keep it.

## Run it

You need Node 24 (see `.nvmrc`) and pnpm. Nothing needs a Cloudflare account.

```sh
pnpm install
pnpm server   # the server, on http://localhost:1337
pnpm app      # the app, in a second terminal
```

Press `w` for the browser, or scan the code with a phone on the same Wi-Fi. Sign in as Ania in one
window and as Marek in another (a private window works), then start a chat.

To see a chat end without waiting a day:

```sh
TACT_DEV_CHAT_LIFETIME="2 minutes" pnpm server
```

## Check it

```sh
pnpm check           # formatting, types and tests
pnpm check:release   # builds the app and looks for test users in it
pnpm format          # fixes formatting
```

## What is where

| Folder         | What it holds                                                          |
| -------------- | ---------------------------------------------------------------------- |
| `packages/api` | Calls, chat messages and their types, shared by the app and the server |
| `apps/server`  | Cloudflare Worker, one Durable Object per chat, D1 for the chat list   |
| `apps/mobile`  | The Expo app                                                           |

The app calls the server through Effect RPC. An open chat uses a WebSocket to its Durable Object,
which is the only place that stores messages.

## Rules

- **Names:** every Cloudflare resource starts with `tact-eu-`, where `eu` is the region set in
  `apps/server/src/region.ts`. The stack's name adds it, so don't pass `name` to a resource. Durable
  Object classes can't contain a hyphen and start with `Tact` instead, like `TactChat`. A test
  checks both. Something shared by all regions would start with `tact-`; nothing is so far.
- **Test users** live in `src/dev` folders and `packages/api/src/dev.ts`. The released server and
  app must not contain them. Tests and CI check that. Until sign-in exists, a released server
  refuses everyone.
- **Versions** are exact, because Alchemy v2 is beta. Update Effect and Alchemy together.
- **Data location:** the database and the chats are set to stay in the EU, by the same region setting.
- **Message limits:** the length of a message and how many a person can send are set in
  `packages/api/src/chat.ts`. The server enforces both.
