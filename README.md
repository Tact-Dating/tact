# Tact

A dating app for iOS and Android. So far people can sign up, fill in their
profile with photos, pass the face check, choose how they sign in, look through a
feed, like each other, write without a match for a diamond, and chat live. A chat
deletes itself after 24 hours unless both people keep it.

## Run it

You need Node 24 (see `.nvmrc`) and pnpm. Nothing needs a Cloudflare account.

```sh
pnpm install
pnpm server   # the server, on http://localhost:1337
pnpm app      # the app, in a second terminal
pnpm site     # the landing page, on http://localhost:4321, needs neither
```

Press `w` for the browser, or scan the code with a phone on the same Wi-Fi. Sign up in one window and
as someone else in another (a private window works). They find each other in the feed once both have
passed the face check, and two hearts open a chat. A browser and Expo Go have no camera for the check,
so "Test" buttons make the moves there.

To try the feed alone, run `pnpm test-people`. It adds five made-up people who like everyone they see, so
a heart for them is a match. After three days they are gone from the feed until it runs again. Running it
again also makes them write first in every chat where nobody has said anything. `pnpm test-people <server> <folder>`
gives them the photos in that folder, `ola-1.jpg` and so on. Photos of faces never go into this repository.

A browser has no map: a drawn one with made-up places stands in for it.

Development sends no texts and never talks to Google or Apple. Any mobile number from a country in
`packages/api/src/phone.ts` works, and a button
marked "Test" fills in its code. Google and Apple open a stand-in page that believes any email. Diamonds in
the shop cost nothing.

### With the real face check, on your own iPhone

This needs a Mac with Xcode and a free Apple account, not the paid membership. A simulator won't do.

1. In Xcode, open Settings, Accounts, and sign in with your Apple account.
2. Connect the iPhone with a cable. In its settings, turn on Privacy & Security, Developer Mode.
3. Keep `pnpm server` running, and in a second terminal run `pnpm iphone`. Pick your iPhone and your
   "Personal Team" when asked. The first build takes a while.
4. If the iPhone doesn't trust the app: Settings, General, VPN & Device Management, your account, Trust.

`pnpm iphone` loads the code from the Mac each time, which is slow but shows changes at once. For a
fast app that holds its own code, run `pnpm iphone:standalone`. It keeps the "Test" buttons and still
needs `pnpm server` on the same Wi-Fi, but no bundler.

If the build stops at signing ("No Accounts" or "No profiles") although Xcode has your account, open
`apps/mobile/ios/Tact.xcworkspace`, pick your "Personal Team" under Signing & Capabilities and press Run
once. After that the command works too.

If Apple says that the bundle id is taken, change `dating.tact.development` in `apps/mobile/app.json`.
Apps built with a free account stop opening after 7 days. Run `pnpm iphone` again then. For an Android
phone, install Android Studio, turn on USB debugging and run `pnpm android`.

### The moderators' page

With `pnpm server` running, `pnpm moderation` shows it on http://localhost:1338. Nobody signs in on your
computer. Report someone in the app, and the report waits there.

"To do" asks one question after another, what can't wait first. "Find" is for one person, and for their old chats.
"Done" is what was decided. On a computer, the number keys give the answers. What each place in the page is called in
its address is in `apps/moderation/src/address.ts`, and what gets asked, and in which order, in `questions.ts`.
Which way the pages move is worked out from how deep each lies (`moving.ts`), and how they move is in `style.css`.
With "Reduce Motion" they only fade.

### A shorter chat

To see a chat end without waiting a day:

```sh
TACT_DEV_CHAT_LIFETIME="2 minutes" pnpm server
```

### The questions about a date

To be asked "Still on?" a minute after agreeing on a date, and "How did it go?" a minute later:

```sh
TACT_DEV_DATE_QUESTIONS="1 minute" pnpm server
```

A minute after "I'm here" they can then say that the other one didn't come, who is asked about it a minute after the
start.

## Check it

```sh
pnpm check           # formatting, types and tests
pnpm check:release   # builds the app and looks for test code in it
pnpm format          # fixes formatting
```

## What is where

| Folder            | What it holds                                                                |
| ----------------- | ---------------------------------------------------------------------------- |
| `packages/api`    | Calls, chat messages and their types, shared by the app and the server       |
| `apps/server`     | Cloudflare Worker, D1 for accounts, Durable Objects for chats, R2 for photos |
| `apps/mobile`     | The Expo app                                                                 |
| `apps/moderation` | The page where moderators read reports and decide                            |
| `apps/site`       | The landing page: plain pages in six languages, no framework                 |

The app calls the server through Effect RPC. An open chat uses a WebSocket to its Durable Object,
which is the only place that stores messages. Each person has two more: one only counts what they
send, for the limits over all their chats, and `TactInbox` knows what is new.

While the app is open it has one WebSocket to its inbox, whatever the number of chats. A chat works out
what each of the two should know (how many messages are unread, whose turn it is) and tells their inbox when
that has changed. If an inbox can't be reached, the chat's alarm tries again. An inbox holds nothing of what
was said. The list of chats itself, with names, is in the database. When a moderator has decided about a photo,
the inbox says `ProfileChanged`, and the app asks for the own profile again.

An iPhone closes its window for photos at once, but can need minutes to hand over the photo, for example from
iCloud. The app isn't told, so the slot shows that it waits, and can be pressed again (`usePickPhotos`).
The phone makes a photo smaller and sends it with `PUT /photos/<id>`, outside of RPC. It is loaded from
an address with a key in it that works for a day or two. Which photos there are is in the database.
All files are in one R2 bucket that only the server can reach (`apps/server/src/Files.ts`):

- `photos/<person>/<id>`: photos and the video of a profile
- `photos/<report>/<id>`: copies that a report keeps
- `chats/<chat>/<message>`: photos, voice messages and round videos. They
  go with the chat.

Locked copies of ended chats are apart from those, in a bucket of their own (`apps/server/src/chat/CopyFiles.ts`).

A file is stored before the message or the state that shows it, and deleted before the record that points to
it.

Better Auth keeps users and sessions and checks what Google and Apple say. None of its web calls are
public: `apps/server/src/accounts` decides who may open an account, and sends and checks phone codes.

## Rules

- **Names:** every Cloudflare resource starts with `tact-eu-`, where `eu` is the region set in
  `apps/server/src/region.ts`. The stack's name adds it, so don't pass `name` to a resource. Durable
  Object classes can't contain a hyphen and start with `TactEu` instead, like `TactEuChat`. A test
  checks both. Something shared by all regions would start with `tact-`; nothing is so far.
- **Test code**, like the stand-ins for texts, Google and Apple, lives in `src/dev` folders and
  `packages/api/src/dev.ts`. The released server and app must not contain it. Tests and CI check that.
- **Region and country** are two things. The region (`eu`) says where data lives and starts every user
  and chat id. The country (`PL`) is stored with each account and decides which rules apply.
- **One person, one account:** a disconnected login can't open another account for 30 days, and every change
  needs a fresh confirmation.
- **A phone number for everyone:** whoever comes with Google or Apple confirms one too, right after the date of
  birth. Until then `next` is "phone" and the server refuses the feed and chats. The number can be replaced, not
  disconnected. If it has an account already, `SwitchAccount` opens that one, moves the new login there and drops
  the one just begun. Bans and rests count for each login of an account, so also for the number.
- **Deleting an account** removes it from the database in one step and ends its chats for both people.
  Three things stay, and once they are on, locked copies of its profile and ended chats: its logins,
  scrambled, for 30 days so they can't open another account, proof of what the person agreed to, for 3
  years, and reports about them. Anything new that is stored about a person has to go with
  the `user` row (`ON DELETE CASCADE`) or be deleted in `Accounts.deleteAccount` or `ChatsOf.leave`.
- **Deleting an account by email:** the page `/delete-account/` offers that. Anyone can write in someone else's
  name, so a moderator ("Find", "Delete an account") types in the number or address from the email, and a code goes there
  (`EmailedDeletions`). To a number it goes as a text, and the moderator never sees it. For an address from Google or
  Apple, the moderator writes an email with it to exactly that address. Only whoever sends the code back gets the
  account deleted. It works for 7 days and five tries. The page has the emails ready in six languages
  (`apps/moderation/src/deletionEmails.ts`). They never tell a stranger whether a number is on Tact.
- **Withdrawing the consent** keeps the account, but only the settings work until the person agrees
  again. Their chats are paused for both people while the 24 hours go on. After 30 days the answers
  about sex, who to meet and what attracts them are deleted. Whatever shows someone to others must leave out people whose
  consent is withdrawn, or who have not finished their profile (`profiles.set_up_at`).
- **New words for the consent** need a higher `MATCHING_CONSENT.version`. The app then shows nothing but the new words
  until the person agrees or withdraws (`NewConsent.tsx`). `MatchingConsent` goes on taking the old version, for apps
  from before.
- **Photos:** three at most, set in `packages/api/src/photo.ts`. The server takes out everything that
  isn't the picture, like the place where it was taken. Others get only those that passed the check
  (`Photos.listFor(id, "others")`), and revealing ones are blurred by the app. Before a row in
  `photos` is deleted, its picture is noted in `photo_files_to_delete`. It is deleted at once, or by the
  hourly clean-up if that fails.
- **The video:** one, optional, up to 30 seconds. It is a row in `photos` with the kind `video`, so the check,
  removing and deleting are the same. The phone films up to a minute and `apps/mobile/modules/video-cut`, our own
  small native part, writes a new file with only what was kept. Never send the film itself. The server empties
  places and titles (`apps/server/src/profiles/mp4.ts`), stores it in parts and sends any range, which iPhones
  need. In a browser, development asks for an MP4 file instead of the camera, and cuts nothing. Chromium from
  Playwright plays VP9, not H.264.
- **Blocking** works in both directions and ends the chat without a goodbye. Whatever lets one person reach
  another must look at the `blocks` table, like the feed, likes and `ChatDirectory.standingOf` do. Nobody is
  told that they were blocked.
- **Reporting** blocks too. `Reports.add` first copies the profile, the dates and the newest messages with their photos,
  voices and videos, because the chat is deleted right after. The files are kept under the report's own id. Reports
  stay when either account is deleted, so nobody gets rid of one by leaving. They hold random ids and a chosen
  name, no login. Never show anyone who reported them.
- **After a chat has ended,** both can still report each other for 90 days. `ended_chats` keeps only the name, never
  what was said, and "Blocked people" in the settings lists them. So a goodbye is no way out of a report.
  Neither is deleting the account: while there is a copy of the profile, the report takes the profile and its files
  from there. Without a copy the name goes with the account.
- **Phone numbers, links and names in other apps** can't stand in a name, a line or the captions of a video
  (`packages/api/src/contact.ts`), and neither can the name of such an app. Unlike in chats this is no question: the
  app says why at the field, and the server refuses it. It finds them with the same rules as the chats.
- **Copies of ended chats** (`apps/server/src/chat/ChatCopies.ts`) are there so that a report can still be checked
  when the chat is gone. Without `TACT_CHAT_COPY_KEYS` nothing is kept. Development has them on, with a key that protects
  nothing. Only chats that began after both had agreed to the words about copies get one (`COPIES_SINCE_CONSENT`). However a chat ends, its alarm copies the messages, dates, photos, voice messages and round videos of its
  last 90 days, a part at a time, and only then forgets them. Left out are how a date went, pictures that were refused,
  and those that nobody but the sender ever saw. A copy goes 90 days after the end (`COPIES_STAY`), also when an
  account is deleted meanwhile, but at most 30 days after one of the two has withdrawn the consent. `hold` keeps it
  for a case. A report about an ended chat takes the messages and files out of the copy. Nobody can look through
  copies: "Look at old chats" on the moderators' page (`apps/server/src/safety/KeptCopies.ts`) finds them only by a phone
  number, an email address or an id, asks why, and writes each search, opening and hold into `moderation_log`. Files
  load when the moderator asks for them, for an hour. Copies of someone whose material is locked are held too, and
  don't open there. Reviewers' demo chats have none.
- **Copies of deleted profiles** (`apps/server/src/profiles/ProfileCopies.ts`) follow the same rules, with the same key
  and switch, in the same bucket. Deleting an account first copies what others could see, which is the name, the age,
  the line, the photos and the video, and how the person signed in. Left out are what they like, who they want to
  meet, where they were and the face check. Profiles that were never finished have no copy. It goes 90 days after the
  account, or after the consent was withdrawn if that came first. A copy that fails is logged, and never stops
  anyone from leaving. Its row has the logins scrambled, to find the person by a phone number
  or an email address and to ban them after a late decision. The
  moderators' page shows it next to the person's ended chats. Moderators never see logins: `open` leaves them out, and
  `loginsOf` is only for an order of an authority.
- **Keys of copies:** `TACT_CHAT_COPY_KEYS` is "1:key", with 32 random bytes in Base64 (`openssl rand -base64 32`).
  To change the key, put a new one in front, like "2:new, 1:old", and take the old one out after 90 days, but not while
  a case holds a copy from before. Without its key, a copy can't be opened again by anybody.
- **Insults** can't be a name or stand in someone's line (`packages/api/src/insults.ts`). The list grows by what
  moderators see. Both are checked only when something new is saved, so what is stored can always be read.
- **Signing out the other phones** ends their sessions and closes what they have open, with `ChatClose.signedOutElsewhere`.
- **Moderators** work on a page of their own (`apps/moderation`), with a Worker of its own that passes calls and
  pictures on to the server. They see chosen names and what a case needs, never logins or who someone wants to
  meet, and only of people with a report, a decision or a waiting photo. Every opening and decision is in
  `moderation_log`. Anything new they can do has to be written there too.
  The released server takes these calls only from that Worker (`MODERATION_HOST`), and only with a proof from
  Cloudflare Access that somebody it lets in has signed in (`moderators.ts`). Without either, the page stays closed.
- **The lock of the moderators' page** (`apps/moderation/src/Lock.tsx`) is for a phone that somebody else holds. The page
  locks as soon as it is left, and after two minutes without a touch. That ends the sign-in for this page only, so
  Cloudflare asks for a face or a finger again. Without a connection it stays locked.
- **Five minutes to undo:** a decision waits in `waiting_decisions` before anyone hears of it, instead of an "Are you
  sure?". The page shows until when it can be undone. A chat's photo that is refused is deleted at once, so that has no
  undo. Material with someone under 18 is locked at once too, and stays in "To do" until somebody has written down that
  the police know.
- **What a person will read** is shown before it is sent, in their language and in English. The page takes those texts
  from the app itself (`apps/moderation/src/reads.ts`), so both always say the same.
- **New photos and videos** go through `PhotoCheck` before anyone else sees them. What it can't tell, or can't
  check because it is broken, stays "checking" and waits on the moderators' page, the oldest first. There they
  are shown, blurred or refused. A refused one on a profile stays for its owner for six
  months, and is then deleted. When only the check refused it, they can ask for a person. When a person did, they can
  say once why that is wrong (`Photos.appeal`). That second answer is final. `photos.decision_id` says which decision
  refused a photo, and the server tells the app in `afterNo` what its owner can still do. A refused one in a chat is deleted at once, and only its message
  stays. The table `chat_files` lists those from chats, with an address that works only for moderators until they
  decide. A chat takes its rows along when it ends.
- **Photos that a person took down** are recognized when they are uploaded again, also in a chat or by somebody else
  (`TakenDown`). For that the table `fingerprints` keeps 256 bits per photo for a year: which waves of light and dark are
  strong in it. The photo can't be made from them, and they say nothing about faces. Smaller, lighter or compressed copies
  are recognized, but not mirrored or cropped ones, and not videos. The same person gets the same answer again. For
  somebody else a match counts like a refusal by the check, so they can still ask for a person. After an appeal that was
  right, the fingerprint is deleted. A moderator can also delete it by hand, on the page about a person, when we mixed
  up two photos or the person objects (`Moderation.forgetPhoto`). Cloudflare Images opens the photos, 5,000 a month for free. When it can't, the photo
  is checked like any other. On your computer only exactly the same file is recognized.
- **Decisions** are made by a person and say what, about which rule and why. The person reads them in the app and
  can appeal once within six months, also with a closed account. Reporters hear whether we did something.
- **A closed account** is hidden at once, and its logins can't open another one, scrambled, for three years. It
  is deleted when the time for an appeal is over, or 30 days after we said no. A decision about
  somebody who has deleted the account bans the logins that still rest (`released_logins`) and those with the copy of the profile. If they opened a
  new account in the meantime, that one stays. When a banned login tries to sign in, the app says which rule it was
  about, and the six months for an appeal by email start. A moderator finds the person by the
  login ("Find") and writes the appeal down there. Whatever shows someone to
  others must leave out `profiles.closed_by`.
- **A new face check** that a moderator asks for stops the time of the person's chats, for 30 days at most.
  An end that is weeks away can also mean a date, so the app checks that the chat is paused too.
- **What moderation keeps:** copies in a report for 90 days after the case and any appeal, decisions and the log
  for three years. Sexual material with someone under 18 is locked: nobody sees it on the page, and nothing
  deletes it, because the police may need it.
- **Feed:** people come ten at once, and near the end the app says whom someone went past and asks again. After
  40 people in 24 hours (`MOST_A_DAY`) the feed stops, so that people choose with care, and a changed app can't
  collect all profiles. Everyone who was sent counts, whatever the filters are. So other filters never bring more
  people, and after the 40 they only choose among these. After 20 people in a row without a like, the app suggests a rest (`REST_AFTER`). Everyone comes once a day at most, and after the last one the app says that
  this is everyone for now. The app always opens with a person,
  the first one of all if they went past everyone, and never with that last page (`opensWith`). The rules for who is shown to whom are in `mayBeShown` in
  `apps/server/src/feed/Feeds.ts`, and the numbers in `packages/api/src/feed.ts`. Each
  ten opens with up to three people who joined in the last week (`NEW_ON_TOP`). After them comes whoever
  liked that person, until they are skipped, and then people who were not in the feed
  yet, in a random order. The app tells the server whom someone went
  past without a like (`Skip`). Those come last, so they are back only when nobody else is left. The app never says
  who liked them, never says how many people fit the filters, and never says how long someone has been away.
- **The hidden score** (`apps/server/src/feed/score.ts` has the numbers) changes
  the order of each ten: up to three new joiners on top, then, shuffled, up to three who liked that person,
  two by chance, and the best ones. The best are 60% how well the two fit and 40% their score. The score never
  hides anyone, and nobody is told about it.
  - It comes from the last 30 days: who answers in chats, who comes to dates, badges, how complete the profile is, and
    the last visit. Points go down when a moderator confirmed a report, when three people blocked someone, and for liking
    nearly everyone. All that takes points away, also chats left waiting and a missed date, is forgotten after 14 days. How many likes someone gets never helps them.
  - When a chat ends, it notes for each of the two whether they answered (`noteWhoAnswered` in `ChatRoom.ts`). A goodbye,
    a chat without a word, one that stood still, and a note with a diamond that got no answer never count. Neither does
    a chat after which someone blocked or reported the other person. The notes don't say who that was.
  - The hourly clean-up works out each score once a day (`apps/server/src/feed/Scores.ts`).
  - Only people who agreed to a consent that says what decides the order (`SCORE_SINCE_CONSENT`) get notes and a score.
    When someone withdraws it, both go within an hour. Without it, they see the feed in the order from before, and what
    they hope for and what attracts them doesn't change their place for others.
  - People can object. Then add a row to `score_objections`. Their score and notes go within an hour, and they get the same
    middle points as everyone without a score.
  - The account for store reviewers keeps the order from before, so that whoever likes them comes first.
  - On a test server, "Hidden scores" in Settings on the moderators' page shows everyone's points and who comes next in a feed.
- **Invitations:** everyone has one link to send with other apps. It says nothing about who sent it. Whoever
  opens it and has passed the face check sees that person once and says hello, which counts as a like, or keeps it to
  themselves. The sender hears only of a hello, never of how many came. Someone who joined with the link and says no
  hello never meets the sender in the feed. For someone who had an account before, the feed stays as it was (`apps/server/src/feed/Invites.ts`). A hello waits over the chats for 30 days. Both
  chose each other, so filters don't count here. Blocks, closed accounts, consent and the demo account do. There is
  no reward for inviting, because that would bring made-up accounts.
- **The code of an invitation** ends after 30 days, after 50 people, or when it is switched off
  (`packages/api/src/invites.ts`). The stores forget which link someone came from, so the page behind it copies the
  code and the app asks for it. It stays on the phone until the questions of sign-up are answered. During
  sign-up the server never says whether a code is right, and nobody can try more than ten wrong ones in a day. The link has the code after a `#`, so web servers don't see it.
- **Invitations open the app** where it is installed (`apps/mobile/src/invites/linkedCode.ts`), with the code filled in.
  With an account they see at once who sent it (`OpenInvite`, `apps/mobile/src/invites/Invitations.tsx`). The own link
  only says that it is that, and one from someone they chat with opens the chat. A link that has ended says the same as
  one from someone who blocked them, hides, or whose chat with them has just ended. Android opens the app from the link itself,
  because the landing page names the key that the app is signed with (`ANDROID_KEY` in `apps/site/src/build.ts`). iPhones
  do that too once `ios.usesAppleSignIn` is set and the deploy has `TACT_APNS_TEAM_ID`, which both need Apple's paid
  membership. Until then they show the page, and its button "Open in Tact" opens the app (`tact://i/CODE`).
- **Speech to text** happens on the phone. Never send sound anywhere for this. `writeDown` (`apps/mobile/src/speech`)
  uses [TinyASR](https://github.com/dkaraush/tinyasr) in all six languages, for voice messages and captions, and gives
  back short phrases with their times. See "Writing down speech".
- **Recordings always stop at once**, however short. One that is too short to use is thrown away, with a note.
- **Captions** are saved with the video, not drawn into it, so people can put them right later. Nobody is
  asked about them when adding a video: the phone writes them down after it is on the profile, in the language
  that is spoken, and where it can't, there are none. People can change, add and remove them in Edit profile. The server refuses numbers, links and names of other apps.
- **Light for the camera** (filming, photos and the face check): `useBrightScreen` and `LightButton`
  (`apps/mobile/src/ui/light.tsx`) make the screen bright and put it back afterwards. The screen around the
  camera has to be `litColors.ground` meanwhile. That is for a face. With the camera on the back, the same button
  turns on the lamp of the phone (`lamp`) instead.
- **Choices don't wait for the server.** `useSendBehind` (`apps/mobile/src/offline/outbox.ts`) shows a change at once,
  sends it behind that, and takes it back with a note if the server refuses it. Consent, logins and deleting still
  wait, because there the app must not say something is done before it is.
- **Without internet** the app goes on, and there is no badge for it. `watch` (`apps/mobile/src/offline/watch.ts`) finds
  out whether the internet or only our server is gone. People hear about it after three seconds, in the place where it
  matters, and everything loads and goes out by itself afterwards. For a new piece, pick one of these:
  - _Nobody has to know_, like a like, a change of the profile, a goodbye, a block or a report: an `Action` in
    `offline/actions.ts`. These wait on the phone, also while the app is closed, and go out one by one in their order.
    They can arrive twice, so the server has to count them once.
  - _It waits, and people should know_, like a message or an answer to a date: `WaitsNote`, a small clock right where
    it was done.
  - _It can't wait_, like paying, signing in, deleting or the consent: `useNeedsInternet` blocks the button and says why.
  - What only shows something uses `useLoaded`, which says "No internet right now" and tries again by itself.
- **No Save buttons** in settings and profile editing. Every change saves itself, and going back is always safe
  (`useSaving` in `apps/mobile/src/saving.ts`). Choices are saved at once, typed words on the way out, and what
  can't be saved is dropped with a note. Buttons stay where they do more than save: the steps of sign-up, putting
  a video on the profile, filters that load new people, ways to sign in, the consent and deleting.
- **Values don't pop in.** `KeepLoaded` (`apps/mobile/src/KeepLoaded.tsx`) loads what the settings, the chats and
  the own profile show when the app opens, and keeps it in memory until the person signs out. Screens read it
  with `useLoaded`, which shows the last known value and asks for a new one behind that. Add to `KeepLoaded`
  whatever a new row in the settings shows.
- **Blurs:** the phone makes a ThumbHash of every photo and video before it is sent (`apps/mobile/src/ui/blurOf.ts`),
  about 30 bytes that hold its colors. The server keeps it next to the photo and sends it only where it sends
  the photo itself, never to someone from whom the photos are hidden. What was sent without one, on a profile
  or in a chat, gets it later from the phone of whoever sent it. Browsers can't make blurs, so photos added there have a plain color.
- **Swiping in the feed** is our own (`apps/mobile/src/feed/swiping.ts`), not a scroll view. A scroll view keeps
  every finger until it stands still, so a quick swipe to the side right after one up would be lost. Browsers
  move the feed by dragging, not with the wheel. While React puts new views in place, our animations
  stand still, so nobody new is drawn during a glide: whoever comes next is drawn already, and the one after
  them follows once the row has stopped.
- **Location** is optional and only looked at while the feed is open, and for "I'm here" below. The phone works out a square of the map,
  about a kilometer wide (`packages/api/src/square.ts`), and sends only that. The server keeps the last one,
  others see whole kilometers, and it is deleted 30 days after someone was last here or as soon as the
  phone's permission is gone and the app is opened. Never send or store the exact place where someone is.
- **Names** are not in the feed. The first time someone sees one is a match.
- **A match** comes by itself, maybe under a finger that is tapping something else. So its buttons, and Android's way
  back, only come a second after the screen is in place (`Match.tsx`). Whoever leaves it unread finds the chat at the
  top of the list, with a dot and "You like each other" until they open it.
- **Whether someone can write** is known before a chat has connected: the inbox says it (`silence` in
  `packages/api/src/inbox.ts`), and `silenceSoFar` in the app decides. While nobody knows, the buttons are blocked.
  A recording that is finished while its sender can't write waits in the field.
- **The profile behind a chat** (`GetPerson`) opens only while both can write in it: not after a goodbye, a block
  or the end, and not while the other person has withdrawn the consent or owes a face check. Someone hidden from
  everyone still shows it to people they chat with, but without the distance and "online".
- **Likes** are deleted after 30 days. The row in `matches` keeps two hearts at the same moment from opening two
  chats, and the two people out of each other's feed for as long as they have one.
- **Matching again:** when a chat ends, the likes between the two go, and `rests_until` keeps them apart for a day
  if the time ran out, or for a week after a goodbye or anything else (`RESTS_FOR` in `packages/api/src/feed.ts`).
  Then the hourly clean-up deletes the match. They are strangers again, come after people who were not in the feed
  yet, and two new hearts open a new, empty chat with an id of its own. Reports take the copies of all their chats.
  Whoever was left with a goodbye, or got no answer to a note, can't send that person a note for as long as
  `ended_chats` knows (90 days), and the feed leaves the diamond out (`takesNotes`). A block still keeps two people
  apart for good.
- **Diamonds:** the server alone knows how many someone has. The table `diamonds` has a row for every purchase and
  every note, and the balance is their sum, so nothing ever sets a balance. The phone sends which purchase it
  made, never a number of diamonds. The packs are in `packages/api/src/diamonds.ts`. The app must not say how many
  are left while someone writes a note, only on their own profile.
- **A purchase** in a store carries the id of the account that paid (`accountToken`), and that account gets the
  diamonds, whoever is signed in. The store keeps the purchase as unfinished until the server has it (`settle` in
  `apps/mobile/src/shop`), and the app sends unfinished ones again when it opens, comes back or gets through again.
  Apple also tells the server by itself, and Google is asked about refunds every hour. All of these may come twice, and count once. After a refund the server takes
  back what is left of the pack, and never more than someone has.
- **A note** costs one diamond and opens a chat without a match (`sendNote` in `apps/server/src/feed/Likes.ts`).
  Its id belongs to the diamond, so sending it again costs nothing. If no chat opens, the diamond comes back, at
  the latest with the hourly clean-up. There is no refund when nobody replies. Until the other person says
  something, the sender can't send anything else in that chat (`canAdd`), and this has to hold for every new
  kind of message. Photos that someone hides stay hidden from the sender until then too.
- **Ticks on own messages** (`Receipt.tsx`): one when the server has the message, two when the other person's phone
  knows about it, two yellow ones when it was on their screen. A phone hears of new messages only while the app is
  open, so the second tick waits until then. It says so once (`MessagesArrived`), and not for a chat on the screen,
  where `Read` follows at once. Only whoever wrote a message learns this, and only up to which one (`receipts`),
  never when. Read is not heard: a voice message counts as read when it was on the screen. A photo that waits for a
  moderator, or was refused, has no ticks.
- **Times** are hidden. Pulling the chat to the left shows when the server got each message, for as long as the finger
  is down (`Timed.tsx`). Between the messages, a new day has its name and the time above it, and three hours without a
  message have the time alone (`sentDay.ts`). A chat that began today starts without one.
- **Photos in a chat** come straight from the camera, never from the gallery. The server checks each one before
  it becomes a message, and keeps it in the chat's own Durable Object. So it is deleted together with the
  chat, and phones hold the picture only in memory. A photo loads with a key that only the two people get.
- **Voice messages and round videos** go the same way as photos in a chat, and are stored there in parts. A round
  video is checked like a profile video. Nothing listens to voice messages. A recording is deleted from the phone
  once the chat shows it. How long, how large and how many a day is in `packages/api/src/chat.ts`. What a finger
  on the button does is in `Composer.tsx`, and what happens to the recording in `useRecorder.ts`. The paper around the
  button grows with the voice (`Pulse.tsx`). The camera gives no loudness, so for round videos it only breathes. In a browser,
  two small files in `apps/mobile/src/dev` stand in for the microphone and the camera.
- **Playing a round video** (`CircleBubble.tsx`): small, it moves without sound. A tap makes it large and plays it with
  sound, the next one pauses it, and a finger on the ring goes back or forward. It gets small again at its end, when
  scrolled away, or when another message plays. In a browser the chat doesn't scroll from on top of a large one.
- **Words under voice messages** come from the sender's phone (`writeDown`), a little later than the sound and in
  the language of the app. Round videos have none on purpose.
- **Long chats** open with their newest 50 messages. The app asks for earlier ones over the same connection, before
  someone has scrolled up to the end of them. When more was written meanwhile than it gets at once, it forgets the
  ones from before, so that a chat never has a hole.
- **The question in a chat** ("A question to go a little deeper", `apps/mobile/src/chat/deeper.ts`) is suggested once
  both have written, and only when someone comes in, so that it never pushes the chat up. It goes out as their own
  message, in their language. After ten messages the hint about a date takes its place.
- **The beginnings of a line** ("A good Sunday is") only help to write it. The server never gets them, and others see
  only what was written.
- **Pictures of the screen:** `apps/mobile/modules/screen-guard`, our own small native part, leaves the app out of
  screenshots and recordings as soon as someone is signed in. Android offers that. Apple doesn't, so there the window
  goes into the layer of a password field: try it on every new iOS. `ScreenCover` lies over the app while the screen
  is recorded (Android tells only from version 15) and after a screenshot on an iPhone. Development builds and builds
  with `EXPO_PUBLIC_TEST_TOOLS` allow screenshots, so that people can show what is wrong. Only the cover for
  recordings works there.
- **A goodbye** ends a chat for both. What was said is gone for them at once. Only the name of one of three lines
  stays, until the other person has seen it or a day is over. It never interrupts them and is no notification.
  Someone who still owes an answer is asked for one, or for a goodbye, three hours before the chat ends.
- **Dates** are kept in their chat (`apps/server/src/chat/Dates.ts`), one at a time. A yes keeps the chat open
  until 24 hours after the date, and cancelling gives it 24 hours from then on. A goodbye still wins. The
  server works out when both are asked "Still on?" (6 hours before, or at 20:00 the evening before if that is earlier and
  the date begins before noon) and how it went (3 hours after the start). How it went for one person is never sent to the other, in no form: only when both liked it do both
  learn that, and the chat stays. A block ends the date too. Only a missed date outlives the chat, see below.
  Whoever waits for the answer to a note can't ask for a date, and being asked for one is an answer.
- **An invitation to a date** offers up to three times (`times`), and one tap of the other person picks one. Until then
  `startsAt` is the last of them, so the question ends when all are over; those that have passed leave the card.
  Afterwards it is the picked one, and only that counts. "Suggest another time" asks back with `insteadOf`, the id of
  the question it answers, and takes its place in one step. If that question has changed meanwhile, it is refused.
- **The place of a date** can be a point on a map (`apps/mobile/src/places`), but doesn't have to be. Both phones
  show the same map, and both ask our server for places (`apps/server/src/places`). It gets the words and the square,
  about a kilometer wide, around the middle of the map, and asks nobody else. What stands at the pin, the phone reads
  from the map itself. When the search fails, people move the map or type a name. See "The map" below.
  The point is kept with the date in the chat and forgotten 24 hours after it, or as soon as the date is off.
  Copies for moderators don't have it.
- **The card of a date** stands between the messages, where the date was asked or answered. While it is out of sight,
  a strip at the top of the chat (`apps/mobile/src/dates/DateLine.tsx`) shows the date until it is over, and a tap opens
  everything about it. The place can be seen on a map (`PlaceView`), and from there in the phone's own maps app. iPhones
  with Google Maps are asked which one (`OpenInMaps`). A place that was only typed is just text.
- **"I'm here"** can be said from two hours before a date until 90 minutes after its start, if it has a point on the
  map. The phone looks where it is, only at that tap, and compares (`apps/mobile/src/dates/amThere.ts`): 150 meters
  away is fine, plus what the phone is unsure about. It sends only that someone has arrived, never where they are,
  and nothing at all when they are elsewhere. The server believes the phone. Both see who has come, and that is
  forgotten together with the point. Missed dates start from it.
- **"I'm here" by itself** (`apps/mobile/src/dates/WatchArrivals.tsx`, `locate.ts`) is offered once a date has a point
  on the map, and stays off without a yes. The offer comes again below "I'm here" around the time of the date.
  When they open Tact during that time, for example when they leave home, the phone looks where it is until
  they have arrived, also while it is locked, and says it for them, but not earlier than 30 minutes before the date,
  because they could only be passing by. To save the battery, iPhones look only roughly until two kilometers are left,
  and Android looks every 30 seconds. Both phones show that it looks. The answer stays on
  the phone. It never begins with the app closed: that needs the permission "Always", which Google Play refuses when a
  feature can do without it.
- **Missed dates** (`apps/server/src/safety/MissedDates.ts`, limits in `packages/api/src/missed.ts`) have
  consequences. The terms and the privacy policy describe them, so change them together.
  - Someone who said "I'm here" and has waited for 20 minutes can say "They didn't come", until three hours after the
    start. Their phone has to be there still. When the other one leaves with a goodbye after the start, they can say
    it at once. If the other one arrives after all, it is taken back.
  - A day later the other one is asked. "We called it off" and "I didn't feel safe" never count. "I was there" is
    believed, unless a second person waited for them within 14 days. Then a moderator looks at it. "I missed it" is a
    warning, sent without a person.
  - A missed date counts for 14 days. Another one in that time, after they have read the warning, goes to a moderator,
    who can stop them from writing for 24 hours, and from the third on for 7 days. It begins when they read it.
    Meanwhile their chats lose no time, and they can still answer, confirm and cancel dates and say that they are there. While they wait for an answer to
    an appeal, they can write.
  - Moderators see the times, the place and the answers, but no messages. What was not decided is deleted after 30
    days, for a moderator 30 days after the answer. The rest goes 6 months after they read the decision, or after it
    was made if they never do. The chat forgets its own note a day after the date.
  - When the one who waited deletes their account, the missed date still counts, without their id.
  - A block or a deleted account after the start has no consequence. That is a way around all this, but nobody
    should have to think about it when they want to get away from someone.
- **Dates cancelled again and again** (`apps/server/src/safety/LateCancels.ts`, limits in
  `packages/api/src/cancels.ts`) have a consequence too. The terms and the privacy policy describe it.
  - An agreed date counts when someone cancels it less than a day before its start, or leaves the chat with a
    goodbye instead. "I don't feel safe" never counts and is written down nowhere. A block, a report, a deleted
    account or a withdrawn consent doesn't count either.
  - With the third one in 14 days they can't ask for or agree to new dates for 7 days. It begins at once and without a
    moderator, but only if the app has warned them before it (`warned`). Then the three count no more.
  - Writing and agreed dates go on. Both people of a chat see until when, and the other one never learns why.
    Every chat asks the database when somebody opens it, and before each new date.
  - While they wait for an answer to an appeal, they can plan dates. Which dates counted is forgotten 6 months after it
    was read, or after the answer to an appeal. The decision itself stays as long as the others.
- **Badges** (`apps/server/src/profiles/Badges.ts`) can be picked once after a date that someone liked. One
  shows when three different people have picked it. A pick counts only one to four days later, so that a new
  badge doesn't point to the last date. Nobody ever gets to know a single pick, or how many there are. People
  can hide their badges, and others see at most three.
- **Notifications** (`apps/server/src/notifications`, `apps/mobile/src/notifications`) tell that someone wrote,
  never what, and two things about an agreed date, see below. People choose between the name, only that there is a message, and nothing. One comes per chat until
  the chat is opened, and none shows while the app is open. The address of a phone belongs to its sign-in and goes
  with it. The chat sends it at once. A phone that Apple or Google didn't take it for goes into the queue
  `tact-eu-late-notifications-...`, which holds only ids and, for a date, its time. The Worker tries again after 1, 5, 15 and 30 minutes, as
  long as the message is unread or the news about the date still true, and then gives up.
- **Notifications about a date** (`apps/server/src/notifications/dateNews.ts`) are only these two, so that they stay few.
  A reminder comes 3 hours before, or at 20:00 the evening before a date that begins before noon, to whoever hasn't said
  yet that they will be there. Dates agreed on so late that nobody is asked "Still on?" have none. And when one of the
  two cancels, says goodbye, blocks the other or is gone before the date, the other one's phone says that it is
  cancelled, instead of "New message". Both lines have the day and time as in Warsaw, but no name and no place, whatever
  was chosen, and "Nothing" turns them off too. A tap on a reminder opens the chat with the next date: the app finds it
  itself, because an id in the notification would show Apple and Google who meets whom.
- **"Did you just agree on Saturday?"** (`apps/mobile/src/dates/agreed.ts`) is found by the phone alone, from the last
  messages. The server never learns it.
- **Before a phone number or a name in another app is sent,** the app asks, in chats and in notes with a diamond
  (`contact.ts` in `apps/mobile/src/chat`, most of the rules in `packages/api`). The phone finds it alone, with rules for all six languages: numbers also
  in words, in several messages or with letters in place of digits, names by a link, an "@", or the app that was just
  talked about. The server never learns it. It only asks and never forbids, once for each in a chat. Without internet
  it asks when the message is written, not when it goes out.
- **New words** for all this, like another nickname of an app or another way to ask for money, belong into
  `packages/api/src/wordLists.ts`. The app has a copy, asks the server for a newer one once a day, and keeps it for
  when there is no internet, so a new word needs only a deploy. The rules around the words are code, and need a new
  app. To take a word away for profiles does too, because the app checks a line before it sends it.
- **A message with a link** is hidden from the one who gets it (`TheirWords.tsx`). A tap tells first where it leads
  (`packages/api/src/link.ts`), and offers to block or report. Links that Tact itself writes would stay visible.
- **Under a message that seems to ask for money** (`money.ts`), the one who is asked gets a warning, for a day or until
  they say it's fine. The one who wrote it never learns that. What people opened or found fine is forgotten when the
  app is closed.
- **The rules** people agree to are texts in the app (`apps/mobile/src/safety/Rules.tsx`), in every language.
- **Messages from Tact** are texts in the app, not a chat on the server. A new rule about chats belongs there
  too.
- **Requests:** what screens ask for at the same moment goes in one request (`batch` in `apps/mobile/src/api.ts`).
  A tab asks again when someone opens it or comes back to it, but not within a minute (`useKeepFresh`), and
  the inbox tells what changes in chats. When a call answers with what it changed, show that answer
  (`makeAhead`, `useTakeAnswer`) and don't ask again. Phones keep photos under the part of the address that
  stays (`sourceOf` in `PhotoView.tsx`), because the rest changes every day.
- **Hourly clean-up:** `cleanUpEveryHour` in `apps/server/src/routes.ts` deletes what is only kept for a
  time. Every job runs, also when another one fails. One that takes only so many at once answers `MORE` and is
  done again, up to five times in a run. `/health/clean-up` fails when for three hours they haven't all worked, or
  one always had too much to do. It says which ones, and `.github/workflows/watch.yml` asks for it every three hours. GitHub mails whoever
  last changed that schedule when it fails. It only runs from the default branch, and GitHub pauses it after
  60 days without a commit. What refers to a file is deleted after the file, never before: a photo is noted
  in `photo_files_to_delete` first. To run the clean-up now: `curl "http://localhost:1337/cdn-cgi/handler/scheduled?cron=17+*+*+*+*"`.
- **Migrations** run in the order of their names, and a deploy fails when a new one sorts before one that is
  already online. So whoever merges later takes the next free number. That is safe as long as its contents
  stay the same, also for databases that have it already. CI compares with main
  (`scripts/check-migrations.sh`), but only when it runs, so look again right before merging.
- **Under 18:** nobody gets an account, and the date is not kept. The phone checks before signing in,
  and the server again after it.
- **Face check:** it runs on the phone (`apps/mobile/src/face`), and the server only hears that it was
  passed. No picture, and nothing measured on a face, may be sent or stored, except for the short time of a comparison
  that someone agreed to, see "Comparing photos with the face". The server picks the moves and
  gives each try a code that works once, for an hour (`FaceChecks.ts`). iPhones let Apple sign the code, which shows
  that our own app ran the check, see "App Attest". Without that proof the server still believes the phone, so this
  stops only simple fakes: texts must not promise that everyone is real. Calls that
  others notice, like a like or a chat, use `CheckedAuthentication`, which needs a passed check.
- **What we don't keep:** names, emails and pictures from Google and Apple. An email is stored only as
  "p•••@gmail.com" and in a scrambled form that can be compared.
- **Versions** are exact, because Alchemy v2 is beta. Update Effect and Alchemy together.
- **Ids** of people, chats, reports and decisions say the region and what they are for, like `eu_user_<uuid>`
  (`packages/api/src/ids.ts`). An id of another kind is refused. Everything else has a plain UUID.
- **Data location:** the database and the chats are set to stay in the EU, by the same region setting.
- **Message limits:** the length of a message and how many a person can send, in one chat and in all
  of them, are set in `packages/api/src/chat.ts`. The server enforces them.
- **Text limits:** how many codes are sent to a number, for an address and in a day are set in
  `apps/server/src/accounts/PhoneCodes.ts`. Texts cost money, so there is a limit for everyone together.

## Look

Everything that belongs to the app is cut from paper: torn edges, notes, hills and scenes. Photos and videos are
what people add, so they stay real pictures and never get a paper look of their own, only a torn edge.

- **Colors:** each screen, sheet and note stands on one paper, from `surfaces` in `apps/mobile/src/ui/theme.ts`.
  Wrap it in `On` (`Screen`, `Paper` and the sheet do that), and everything inside picks colors that can be read
  there: `<Text color="soft">`, or `useSurface()`. Chats and settings are white, sheets are cream, the rest is mostly
  dark green. The colors people pick for themselves are papers too.
- **Shared parts:** `Paper` is a torn piece, `Frame` a photo with a border, `TornEdge` the edge between two parts of
  a screen, `Tiles` a grid of things to pick. `seed` decides how the edge is torn, so two next to each other
  should have different ones.
- **Free room:** goes to the photo. The part with the words is only as high as what is in it, with one normal gap above
  the buttons, on the first page of a profile (`useFirstPage`) and on "You". White on a photo at the very top, like the
  clock, needs `TopShade`.
- **Going on:** the button at the bottom of a sign-up step can always be pressed. When something is missing, `useMissing`
  and `Missing` say what, right where it is missing, and that part moves a little. No gray button without a reason.
- **What can be pressed:** a torn piece of paper with an icon and a title looks like a button, so in lists and settings
  only what opens something gets one. What is only good to know is plain text.
- **Pictures:** `Scene` shows a landscape and `Sticker` a small thing, from `apps/mobile/assets`. They are drawn as SVG
  in `apps/mobile/drawings`, together with the icon and the opening screen. After a change there, run
  `node apps/mobile/drawings/draw.mjs`.
- **Pages for someone new:** `WelcomePages` shows three between "Get started" (or the code of an invitation) and the
  date of birth, once on a phone, and again under "How Tact works" in the settings. Someone who signs in never meets
  them. They may only say what the app does, with one idea on each, and nothing there moves by itself.
- **Fonts:** Newsreader for titles and Inter for everything else. Newsreader has no Cyrillic letters, so Ukrainian and
  Russian titles are in Source Serif 4. Both files hold only the letters we need and are called `TactTitle`.
- **The name** where it stands alone is a picture, `wordmark`, with each letter cut from its own paper. In a sentence
  it is plain text.
- **Sheets:** only something that slides up over a screen, through `BottomSheet`, may look like a sheet.
  It brings its paper handle, so it has no "Not now", "Back" or × of its own, only the answers to a question.
  A swipe down, a tap on the handle or beside the sheet, and Android's back button all call its `onClose`, so that
  must change nothing: no sending, saving or deleting, and typed text is kept for the next time. Give it `stays` only
  while something is on its way that closing wouldn't stop. Put sliders and long text fields in `HoldsStill`, or the
  swipe takes the finger.
- **Torn edges:** the paper below one has no shadow. The iPhone draws it over the edge, as a straight gray line.
- **Movement:** a deeper screen comes in from the right, and a sheet from below. Steps inside one screen go in
  `Slides`. A whole screen that is not one of the router's, like the goodbye, goes in `CoverScreen`, never in a
  `Modal` that fades. Fading is only for people who turned movement off.
- **The way back:** the arrow is always in the same place, from `apps/mobile/src/ui/space.ts`. `Screen`,
  `SettingsScreen`, `ChatHeader` and `CloseCorner` take care of that. The link under the buttons is `BottomLink`, last
  on a screen or a sheet, 8 points under the button.
- **Waiting:** no spinners, no empty screens and no empty places for photos. `PhotoView` shows the colors of a photo
  until it is there, and `OverBlur` does that for a video. It keeps a blur under the video too, because iPhones draw it later than they say. `TextBar` and `Breathing` stand where text and other
  things will be, inside `WhileLoading`, which also says when the connection is slow. `EdgeLine` goes round what
  is being sent, as far as it is sent. A button that waits says what happens, through `waiting`.
- **Shapes never flash:** they come only after 400 ms, and then they stay for a moment and fade over into what was
  loaded (`apps/mobile/src/ui/shapes.ts`). Use `Loads` for a whole part of a screen, and `useShapes` where only a word
  is missing. Never switch between a shape and the real thing directly.
- **Every chat begins with the person** (`apps/mobile/src/chat/Beginning.tsx`): the photo, their line and what both picked
  stand above the first message for as long as the chat is open, and each new message pushes them up.
- **Chats open with what they had** (`apps/mobile/src/chat/remembered.ts`), also without a connection and after the app
  was closed. `KeepChats` keeps a copy on the phone: the list, what the inbox said, the newest 50 messages of every chat
  that was opened there, and what the server doesn't have yet: texts, decisions about the chat or a date, where an unsent
  file is, and the waiting actions. Those go out by themselves once there is a connection. When a chat ends before a
  message got out, only the name stays for a day, so that the list can say so. Photos, videos and recordings are not in
  the copy, only their colors and where to load them.
- **The copy of the chats** is encrypted (`copyOnPhone.ts`). Its key is in the keychain of this phone alone, and the file is
  in the cache folder, which phones leave out of backups and may empty when they run out of space. A chat leaves the
  copy when it ends, after a goodbye or a block, and when its time runs out, even without a connection. All of it goes
  when someone signs out, deletes the account or withdraws the consent, and when a moderator closes the account.
  Whatever a new piece adds to `ChatCopy` has to follow these rules, and the privacy policy has to say it.
- **Sending a picture:** it is drawn by the same component before and after, and `local` in `PhotoView` keeps the
  phone's own copy under the one from the server. A new view starts empty, which looks like a flash.
- **Checking a picture:** a line runs round it until it is decided, and a tick shows that it is through
  (`apps/mobile/src/profile/CheckedPhoto.tsx`). The screen asks the server again by itself (`useAwaitCheck`).
- **People without a photo** get the shape in `Nobody`, never a made-up photo.

## Texts and languages

The app speaks Polish, English, Ukrainian, Russian, German and Spanish. It follows the phone, and
people can pick another language in the settings. English is used when we don't have the phone's.

- **Where:** `apps/mobile/src/texts` has one file per language, with a group for each screen. `en.ts`
  sets the shape, so a text that is missing in another language is a type error.
- **In a screen:** `const texts = useTexts()`, then `texts.settings.title`. A text with a value in it
  is a function. Code outside a screen takes `texts: Texts` as an argument.
- **From the server:** only reasons, like `wrongCode`, never sentences. The one exception is the text
  message with a code, in `apps/server/src/accounts/codeText.ts`.
- **Tone:** informal and short. Translate the meaning, not the words. Never use a form that says
  whether the reader is a man or a woman, like a Polish or Russian past tense.
- **Consent:** its exact words are in `packages/api/src/account.ts`. The server stores the version and
  the language someone agreed in.
- **Made-up names:** `packages/api/src/madeUpName.ts` has each word in every language. A name is saved the way it was
  made, and recognized by its words when it is shown. So every name of a person goes through `useShownName` in the app
  and `nameIn` on the server.
- **A new language:** add it to `packages/api/src/language.ts` and `app.json`. The type errors then
  show everything that is missing.

## Errors in the app

When something goes wrong in the app, we can see it under Settings, "Errors in the app", on the moderators' page
(`apps/mobile/src/errors`, `apps/server/src/errors`). No other company gets these reports.

- **Only after a yes.** The app asks once, after the first error and when one of the tabs is open, and there is a line
  for it in the settings. Before the yes, errors are only in memory. A no, signing out and deleting the account
  delete what waits, and whoever signs in next is asked again. So an error that closes the app for somebody who wasn't
  asked yet is lost.
- **Never anything private.** `AppError` in `packages/api/src/appErrors.ts` is all that a report can say. The words of an
  error can quote a message or an address, so only sentences from `KNOWN_SENTENCE` get through. The server refuses the
  rest too. Add new sentences there only when they can't hold what somebody typed.
- **Nobody knows whose phone it was.** Reports go without the sign-in, the server keeps only the day, and the
  Worker's `observability` keeps Cloudflare from logging requests with their internet addresses. Don't turn that on.
- **In the code:** `notice("The camera failed", error)` instead of `console.warn`, with a fixed sentence. What nobody
  caught comes by itself (`catchAll.ts`). A missing connection is no error.
- **Limits:** an error counts once each time that the app is opened. All phones together can send 1,000 a day, because
  anyone can call this. Everything is deleted after 90 days.
- **Not in there:** crashes of native parts and a phone that runs out of memory. Apple and Google show those in App
  Store Connect and the Play Console.
- **Which version:** a build knows its commit from `EXPO_PUBLIC_BUILD`, so set it for every build.
- **From a place to the code:** the names of functions are the ones from the code. For the line, check out the commit,
  run `pnpm exec expo export --platform ios --source-maps --output-dir /tmp/app` in `apps/mobile` with the same
  `EXPO_PUBLIC_` values as the build, and then `pnpm exec metro-symbolicate /tmp/app/_expo/static/js/ios/*.map 1 2345`
  for "1:2345".

## On Android

After every merge to `main` that changes the app, GitHub builds it for Android and opens it once on an emulator
(`.github/workflows/android.yml`). Pull requests that change native parts are built and opened too. The file is under
Actions, in the run, as `tact-android`. It uses the test server and runs on 64-bit phones.

It is signed with the key every new Expo project has, which anyone can use. A store needs a key of our own.

## The landing page

`pnpm --filter @tact/site build` writes the pages to `apps/site/dist`. Polish is at `/`, every other language in
its own folder, like `/en/`. Every deploy of the test server puts it online too, at `SITE_ADDRESS` in
`packages/api/src/site.ts`. The app sends people there with invitations.

- **Texts:** `apps/site/src/texts`, one file per language, with the same rules as in the app. Words on the drawn
  phones are the app's own where it has them, so change both.
- **Nothing from others:** no cookies, no visitor counting, and the fonts come with the page. The headers in
  `apps/site/src/build.ts` make browsers refuse anything else.
- **Pictures:** only our own paper-cut drawings, in `apps/site/assets`. No photos. The name is always the one in
  pieces of paper, and no picture has other words in it, because it can't be translated.
- **Headings:** Newsreader has no Cyrillic letters, so Ukrainian and Russian use Source Serif 4.
- **Promises:** only what Tact does. Never that everyone is real or that nobody is left without an answer.
- **Invitations** lead to `/i/` in each language, the only pages with a script (`src/invitation.js`). Once the app is
  in the stores, build with `TACT_APP_STORE` and `TACT_GOOGLE_PLAY`, or the page says that it comes and to
  ask for a new link then, because a code ends after 30 days.
- **Privacy policy and deleting an account:** `/privacy/` and `/delete-account/`, and the same under `/en/`. The stores
  link to them, so these addresses stay. The policy is the app's own text from `apps/mobile/src/legal`. How to delete
  an account is in `src/deleting.ts`: when the policy changes what stays and for how long, change it there too.
- **Address:** it is a free one from Cloudflare so far, and search engines are asked to leave that out. For our own,
  change `SITE_ADDRESS`, and keep the old address working, because apps and messages have it.

## The test server

After every merge to `main`, once the checks pass, GitHub puts the server online as the stage `test`.
The address is in the summary of that run, under Actions, and stays the same. To use it in an app,
build the app with `EXPO_PUBLIC_SERVER_URL` set to it.

It is the released server, without the development test calls. Until texts, Google and Apple are set
up, the way in is a test number: +48 100 000 000 to 009, each its own person. They get no text. The code
is the last digit of the number, four zeros, and what should happen. For +48 100 000 007:

| Code     | What happens                                      |
| -------- | ------------------------------------------------- |
| `700001` | Signs in                                          |
| `700002` | Signs in and closes the account, like a moderator |
| `700003` | The number was disconnected and rests for 30 days |
| `700004` | The code is too old                               |
| `700005` | The account was closed and is deleted already     |
| Others   | The code is wrong                                 |

An appeal against `700002` waits on the moderators' page, like a real one. `700001` opens the account again, but not
one that a moderator closed.

Anyone can guess these codes, so `TACT_TEST_NUMBERS` must stay off on a server with real people. With it the server
also takes a face check without a code, from apps built before 28 December 2026 and from `pnpm test-people`.

`pnpm test-people <address>` adds the made-up people there too. They use the last five test numbers. The workflow
"Keep the test people around" runs it every day, so that they stay in the feed and like whoever is new. It has no photos
of faces, so after emptying the server, run it by hand with the folder first.

Cloudflare's AI decides about new photos and videos there, and what it isn't sure about waits for a moderator. With
`TACT_PHOTO_CHECK_STAND_IN` and without `TACT_PHOTO_CHECK_AI`, everything gets through.
`PUT /test/photo-check` says what the AI thinks of a JPEG and what its fingerprint is, or of an MP4 with `?kind=video`, for
anyone who is signed in. It stores nothing. Send only made-up pictures there.

Nobody has to wait for a comparison: the AI decides at once. Under "How good is the AI?" in Settings, moderators can
look again at what it decided about profiles, without knowing its answer. Where they say something else, their answer
counts from then on. Photos from chats are left out, because nobody looks at those without a reason. The page counts
how often the two agree and lists where they don't. The table `ai_opinions` keeps only what both said, for 90 days, and no copy of the picture. Before the AI is
turned on for real people, look there for what it was too mild about.

`TACT_PURCHASE_STAND_IN` gives diamonds away in the shop, with test prices.

The deploy needs these secrets in the repository's settings, under Secrets and variables, Actions:

| Secret                  | What it is                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID` | The long id in the address of Cloudflare's dashboard                                                  |
| `CLOUDFLARE_API_TOKEN`  | May edit Workers Scripts, Workers R2 Storage, Queues, D1 and Secrets Store, and read Account Settings |
| `TACT_AUTH_SECRET`      | See below                                                                                             |
| `TACT_PHOTO_CHECK_AI`   | Optional. "yes" lets Cloudflare's AI decide clear cases                                               |
| `TACT_REVIEWER_LOGIN`   | Optional. See "The account for store reviewers"                                                       |

The deploy also puts the moderators' page online. Its address is in the same summary.

The first deploy also makes the Worker `tact-eu-state`. It holds what Alchemy remembers about our
resources, so never delete it.

## The account for store reviewers

Apple and Google try the app before it is in their stores. They sign in with a phone number like everyone
else, but it is one that no phone can have, and its code never changes. Both are in the secret
`TACT_REVIEWER_LOGIN`: `+4810`, seven digits, a colon and six digits. Make them up yourself, and never write
them in this repository, because it is public. Without the secret this way in is off.

Every sign-in with it puts the account back to how a reviewer should find it (`apps/server/src/demo`): a
finished profile with a passed face check, people to like, four of whom answer with a match, and one chat in
each state. Blocks are taken back. Whoever tests the app at the same moment sees their chats start over too. Deleting the account is
fine, the next sign-in makes a new one.

- **Kept apart:** `profiles.demo` is 1 for this account and everyone it meets. The feed shows them only to
  each other. Whatever else shows people to others has to look at it too. Reporting one of the demo people
  only blocks them, so moderators never see such a case.
- **Demo people** have "Demo" in their name, never answer, and nobody can sign in as one. Their pictures are
  drawings of ours. Never use photos of real people there.
- **Badges** of demo people are set there too, and "Demo Adam" asks for a date. The account has five free
  diamonds, also while the shop is closed.
- **"Demo Jan"** joined with the link of the account and says hello, so the invitations can be tried too.
- **The photo and the voice message** in the chats are in `demoChatFiles.ts`: a drawing and a computer voice.
- **A new kind of chat** needs an entry in `DEMO_CHATS` in `demoPeople.ts`. It is made with the same commands
  that phones send.
- **With Google or Apple** a reviewer is asked for a number like everyone else. The one above opens the account
  for reviewers there too, and their own login isn't added to it.
- **In development** the number is +48 101 234 567 and the code 123456.

## App Attest

After a face check the app makes a new key and lets Apple sign it together with the code of the check
(`apps/mobile/src/face/proveApp.ts`). The server checks Apple's certificates, the code, the key and which app it was
(`apps/server/src/accounts/appAttest.ts`). It asks nobody for that, and keeps no key. This proves that our app,
unchanged, ran on a real iPhone. It says nothing about the face.

- `TACT_APP_ATTEST_APPS` holds the SHA-256 of `<team id>.<bundle id>` for each app, with commas between them:
  `printf %s '<team id>.<bundle id>' | shasum -a 256`. Without any, nobody looks at proofs.
- `app_proof` in the table `face_checks` says "AppAttest", or why there is no proof. A check without one counts
  anyway, until `TACT_APP_PROOF_NEEDED` is "yes".
- With `TACT_TEST_NUMBERS`, apps that come straight from Xcode count too.
- Apple says that App Attest needs a registered app id. Simulators, browsers and Expo Go don't have it.

## Comparing photos with the face

Whoever wants can have the phone check that their photos show them (`apps/mobile/src/compare`). Others then see a
small mark on the profile. The terms and the privacy policy describe it, so change them together.

- It runs only after a "yes" to `COMPARING_CONSENT` in `packages/api/src/photoMatches.ts`. A change of its meaning needs
  a new version. Before that yes, nothing may look at a face in a photo.
- The first time, the person looks into the camera once more and does the moves of a face check, because nothing is
  kept from the check at sign-up. Later photos are compared with their photos that match already, loaded from the
  profile again, so nobody has to look again for each one. Only photos with a single face stand in for the camera. It
  is asked again when none is left, when they don't show one person, or after stopping it in the settings.
- Everything about it stands under the own photos in "Edit profile": the offer, the marks, what didn't match. No other
  screen repeats the photos. The settings only have a way to stop it.
- `comparison.ts` says what comes next, and `atoms.ts` keeps it for as long as the screen is open, so a new comparison
  never begins with old photos.
- `apps/mobile/modules/same-face` cuts the faces out, paints over everyone else and lets Apple's MediaIntelligence sort them by person. That needs iOS 27.
  Other phones, Android too, don't offer it, but show the marks of others.
- Pictures and the numbers of a face lie in the phone's cache, in a folder of each comparison. It is deleted right after,
  when someone leaves, and when the app starts.
- The server hears only which photos match, together with a code that works once (`PhotoMatches.ts`). It never hears
  that one didn't, or that someone said no, so keep that out of logs too.
- A match belongs to one photo and goes with it. Stopping it in the settings deletes all of them.
- The mark is for people only. The feed's order, the score, limits and moderators must not use it, because saying no may
  not cost anything. The phone can be wrong, so texts must not promise more than "the same face, says their phone".

## Before a release

Nothing here is needed for development. The server reads these when it is deployed. Without its value
a way to sign in is off, and only the secret is required.

| Setting                     | What it is                                                                |
| --------------------------- | ------------------------------------------------------------------------- |
| `TACT_AUTH_SECRET`          | 32 or more random characters. Never change it: that signs everyone out    |
| `TACT_GOOGLE_CLIENT_ID`     | A "Web application" client from Google Cloud                              |
| `TACT_APPLE_CLIENT_IDS`     | The app's bundle id and the Services ID, with a comma between them        |
| `TACT_ACCESS_TEAM`          | The team name in Cloudflare Zero Trust, see below                         |
| `TACT_ACCESS_AUD`           | The audience tag of the moderators' page there                            |
| `TACT_TEST_NUMBERS`         | Optional. "yes" lets test numbers in. Never where real people are         |
| `TACT_PHOTO_CHECK_STAND_IN` | Optional. "yes" shows every photo unchecked. Never where real people are  |
| `TACT_PHOTO_CHECK_AI`       | Optional. "yes" lets Cloudflare's AI decide clear cases                   |
| `TACT_CHAT_COPY_KEYS`       | Keys for copies of ended chats, see above. Without one, none are kept     |
| `TACT_REVIEWER_LOGIN`       | The number and code for store reviewers, see above                        |
| `TACT_PURCHASE_STAND_IN`    | Optional. "yes" gives diamonds for free. Never where real people are      |
| `TACT_APPSTORE_BUNDLE_ID`   | The app's bundle id. Sells diamonds through Apple, see "Selling diamonds" |
| `TACT_PLAY_PACKAGE`         | The app's package name. Sells diamonds through Google Play                |
| `TACT_PLAY_KEY`             | The JSON key of the service account for that, see "Selling diamonds"      |
| `TACT_APP_ATTEST_APPS`      | Optional. Apps that Apple's proof counts for, see "App Attest"            |
| `TACT_APP_PROOF_NEEDED`     | Optional. "yes" refuses face checks without it, see "App Attest"          |
| `TACT_SMSAPI_TOKEN`         | A token from SMSAPI that may send texts                                   |
| `TACT_SMSAPI_SENDER`        | Optional. A sender name that SMSAPI approved                              |
| `TACT_APNS_KEY`             | The text of Apple's .p8 key for notifications                             |
| `TACT_APNS_KEY_ID`          | The id of that key                                                        |
| `TACT_APNS_TEAM_ID`         | The id of the Apple team                                                  |
| `TACT_APNS_TOPIC`           | The app's bundle id                                                       |
| `TACT_FIREBASE_KEY`         | The JSON key of a Firebase service account, for Android                   |

**Old apps.** People keep an app for months, so every later server has to go on talking to it. For each store
release run `pnpm --filter @tact/server save-level` and commit the file. It keeps what that app says and reads, and
`oldApps.test.ts` compares all of them with the current code. If the command asks for it, raise `APP_LEVEL` first.
When the test fails, keep the old call as it was and add a new one, or give apps below the new level something they
can read. Only if neither works, raise `OLDEST_LEVEL` once the new version is in both stores: older apps then show
nothing but a screen that asks for the update. `EXPO_PUBLIC_APP_STORE_ID` is the number of the app in the App Store,
for the button there. The test doesn't see rules that are plain functions, or the paths for photos and clips. Lists
that will grow, like badges and what attracts people, use `onlyKnown` or `knownOr`, so that old apps leave out what they don't know.

### Signing in on the moderators' page

Cloudflare Access stands in front of the page's Worker (`tact-eu-moderation-...`) and lets moderators sign in with
Google. This is set up by hand in Cloudflare's dashboard, so our deploy needs no rights for it. The test server has it.
For another server:

1. In Zero Trust, pick a team name. Under Integrations, Identity providers, add Google with a "Web application" client
   from Google Cloud. Its redirect address is `https://<team>.cloudflareaccess.com/cdn-cgi/access/callback`.
2. Under Access controls, Policies, make one that allows only the addresses of moderators ("Tact moderators").
3. In Workers & Pages, open the Worker, then Security. Enable access for all traffic, with that policy.
4. Under Access controls, Applications, open the new one. Allow only Google as login method. In "Additional settings" is
   its audience tag. Put it into `TACT_ACCESS_AUD`, and the team name into `TACT_ACCESS_TEAM`. Neither is a secret. For
   the test server both are in `.github/workflows/ci.yml`.

5. Under Access controls, Access settings, allow "Biometrics", but don't apply it to everything by default. In the
   application, under Login methods, MFA, choose it with "Requires MFA on every access", and a session of 15 minutes.
6. Switch on the App Launcher for the same policy. Moderators add their phone and computer once at
   `https://<team>.cloudflareaccess.com/AddMfaDevice`.

That rule in Access is the only list of moderators, so never let it allow everyone. The log shows the address somebody
signed in with. The addresses are private, so keep them out of this repository. Deleting the application in Access and making a new one changes the audience tag.

The app needs `EXPO_PUBLIC_SERVER_URL`, `EXPO_PUBLIC_GOOGLE_CLIENT_ID` and, for Android,
`EXPO_PUBLIC_APPLE_SERVICES_ID` when it is built. These are public.

Notifications are off until the app is built with `EXPO_PUBLIC_NOTIFICATIONS=yes`. Until then nothing in the app
mentions them. An iPhone build with it needs the paid developer membership and fails without it. For Android,
`TACT_GOOGLE_SERVICES_FILE` is the path of the `google-services.json` of a Firebase project. The server needs all
four `TACT_APNS_` settings for iPhones, and `TACT_FIREBASE_KEY` for Android.

### Selling diamonds

Diamonds are sold on iPhones by a server with `TACT_APPSTORE_BUNDLE_ID`, and on Android phones by one with
`TACT_PLAY_PACKAGE` and `TACT_PLAY_KEY`. One works without the other. Everywhere else the app offers none: no shop, no
button that leads to it, and the diamond next to the heart only for people who have some. The id of the account goes
with every purchase, so the right person gets the diamonds, and nobody can use a receipt again with a new account.

**Apple.** The server needs no key. Everything about a purchase comes signed, and `appleSignature.ts` checks that.

In App Store Connect, for the same bundle id:

1. Accept the Paid Apps Agreement and fill in the bank and tax forms. Until it is active, the store shows no prices.
2. Make three consumable purchases with the product ids `diamonds3`, `diamonds7` and `diamonds15`, each with a name in
   every language, a price and a picture of the shop for the reviewers. The app shows the price that is set there.
3. Under App Information, enter `https://<server>/stores/apple` for App Store Server Notifications, for production and
   the sandbox, version 2. Refunds are only heard of there.
4. Send the three to review together with a version of the app.

TestFlight and Apple's reviewers pay nothing: Apple marks their purchases as "Sandbox", and they count like real ones.
Whoever tests through TestFlight on the server for real people gets diamonds for free there.

**Google Play.** The phone sends only the name of a purchase, and the server asks Google about it (`playStore.ts`).
Once the diamonds are there, the server tells Google so. Google gives the money back after three days for a purchase
that nobody finished, which is also what happens when the account that paid is gone. Every hour the server asks for
refunds of the last 30 days (`Purse.askForRefunds`), so nothing has to be set up for Google's own notifications. Nobody
has tried it with a real purchase yet.

In the Play Console, for the app with the same package name:

1. Set up a payments profile, and upload a build that has the store in it, at least for internal testing. Before that,
   the console lets nobody make products.
2. Make three one-time products with the ids `diamonds3`, `diamonds7` and `diamonds15`, each with a name in every
   language and a price for one "Buy" option. Leave "multi-quantity" off, because the server refuses such purchases.
3. In Google Cloud, switch on the Google Play Android Developer API, and make a service account with a JSON key. Invite
   its address under Users and permissions in the Play Console, with "View financial data, orders, and cancellation
   survey responses" and "Manage orders and subscriptions" for this app. The key goes into `TACT_PLAY_KEY`. It may take
   a day until Google accepts it.
4. Add testers under License testing. They pay nothing, and what they buy counts like the rest.

Whoever gives money back in the Play Console has to choose "Remove entitlement" too. Without it the server never hears
of the refund, and the diamonds stay. Google also doesn't say when a refund was taken back, so those diamonds don't
return by themselves.

### The map

Nothing here needs a key or an account.

**What it shows** comes from [OpenFreeMap](https://openfreemap.org), which gives away maps made of OpenStreetMap,
also to businesses. It promises nothing about being there tomorrow, so if it ever fails too often, put another
source with the OpenMapTiles schema into `TILES` in `apps/mobile/src/places/mapStyle.ts`: a paid one, or our own copy
of the files that it offers. Phones ask it for the part of the map that they show, so it sees their internet address.
The names on the map have to stay. The colors are in the same file, in `paper`.

**The search** reads our own files with the places of the whole world, in the bucket `places`. How they are built is in
`apps/server/src/places/placeFile.ts`. They hold where people could meet (`KINDS` in `scripts/places/fetch.py`), and
the streets and towns of those places, but no house numbers. What is close to the middle of the map comes first. Farther
away it finds towns, and places if the town is named too. The names are from Meta, Microsoft, Foursquare and others,
whose licenses want the [page that names them](https://docs.overturemaps.org/attribution) linked under what is found.

The workflow "Places" makes the files out of [Overture Maps](https://overturemaps.org), which has a new release
every month. Start it by hand on GitHub: after the first deploy, because until then the search finds nothing, when
the places should be newer, and after a change to how the files are built. It puts the new files next to the old
ones, changes the search over, and deletes the old ones. Dates keep the name and the point that they have.

Don't use Google's search instead. Customers in the EU [may not show](https://developers.google.com/maps/comms/eea/places)
the names it finds together with a map, and nobody may keep them.

### Writing down speech

TinyASR comes from Telegram, under the Apache License 2.0. A voice message or a profile video goes through these steps
on the phone:

1. A small model finds which language of the profile it is, and only those count. Without any that we can write down,
   the app's language counts. With six seconds of speech or more it also notices when it is clearly another language,
   and then there are no words.
2. The phone loads a pack of about 32 MB for the language, once, from our server (`speechRoute`). It lies in the
   cache, so the phone may delete it, and then it is loaded again. The first message gets its words later.
   Quiet recordings are made louder first, only for this, and short ones without words are tried again.
3. Only while the files can't be loaded, Apple's recognizers do it, on iPhones with iOS 26. `bestHeard` then picks the
   language that fits, or nothing.

- **The recording** has to stay on the phone until its words are written down, and by then the message is in the chat, so
  that nothing else needs the file. `holdFile` (`apps/mobile/src/chat/unsentFiles.ts`) keeps it for that long.
- **The files** are in the bucket `speech`. The workflow "Speech" puts them there. Start it by hand on GitHub after the
  first deploy, and when `SPEECH_VERSION` or the packs in `packages/api/src/speech.ts` change. Without them, nothing
  breaks: phones go on with step 3.
- **The library** is in `apps/mobile/modules/speech`, ready made, so nobody needs Rust to build the app.
  `build-tinyasr.sh` there makes it again for a newer version. `ios/tinyasr/heard.c` is ours and the same on both phones.
- **Another language:** add its pack to `packages/api/src/speech.ts` and its sum to `scripts/speech/files.sha256`.
- **How good it is:** with 100 recordings of people reading in each language, squeezed like our voice messages, 7% of the
  words were wrong, and with 54 to 60 in English, German and Spanish 6 to 8%. With six other voices behind, it was 24 to
  45%.

### What costs money

Decide for each before a release whether it is on. All but the last one can be turned off later without a new app.

| Service                                   | Turned on by          | Without it                                                   |
| ----------------------------------------- | --------------------- | ------------------------------------------------------------ |
| Texts with codes, SMSAPI                  | `TACT_SMSAPI_TOKEN`   | Nobody can confirm a phone number                            |
| AI that looks at photos, Cloudflare       | `TACT_PHOTO_CHECK_AI` | Moderators look at every photo                               |
| Cloudflare itself, above the free amounts | The account's plan    | The server stops for the day at the free limits              |
| Apple's developer membership              | The account           | No App Store, sign-in with Apple or notifications on iPhones |

### To do

- Go through "What costs money" and decide what is on.
- Before the Android release, add the licenses of its native libraries to `apps/mobile/licenses/by-hand`. Gradle
  adds them, so the script doesn't see them. The iPhone's are there.
- For "I'm here" by itself, declare in the Play Console that Tact uses a foreground service for the location, with
  [a short video](https://support.google.com/googleplay/android-developer/answer/13392821) of someone who says yes to
  it. Tell Apple's reviewers why the app looks in the background: only on the way to a date, and only after a yes.
- Try missed dates with two phones at a real place, from "I'm here" to the question the next day.
- Decide who takes over when a moderator locks material for the police, and how the police are told.
- At Google and for Apple's Services ID, enter `https://<server>/signin/return` as the return address.
- In `apps/mobile/app.json`, replace `dating.tact.development` with the real id of the app, for both
  phones, and set `ios.usesAppleSignIn`. Apple's sign-in needs the paid developer membership.
- Decide whether `TACT_PHOTO_CHECK_AI` goes on. What it asks the AI is in `apps/server/src/profiles/aiLook.ts`. It
  decides clear cases, and moderators get the rest. When it fails, or the free amount of a day is used up, they get
  everything, just like without it. Cloudflare may run it outside the EU, so the privacy policy has to say so.
- Set `TACT_APP_ATTEST_APPS` once the app is signed with the paid developer membership, see "App Attest". For Android,
  add Play Integrity as another kind of `AppProof`: `@expo/app-integrity` has it too. Only then can
  `TACT_APP_PROOF_NEEDED` go on, because until then it keeps every Android phone out.
- Try comparing photos on a real iPhone with several people, some of them alike: Apple doesn't say how often it is
  wrong, or for whom.
- Turn on purchases in both stores, see "Selling diamonds", and buy, refund and interrupt one on a real phone of each
  kind. Neither store was ever tried with a real purchase.
- For Android, sign the app with a key of our own that is not in the repository. Pass the face check on a real Android
  phone first: emulators have no face to show, and which side counts as left was never confirmed there.
- Fill in what stands in [BRACKETS] in `apps/mobile/src/legal`, in both languages: who runs Tact, the date the texts start
  and who carries the email. The Polish and the English text say the same, so change them together. When a change
  matters to people, raise `TERMS_VERSION`. Both texts name the oldest phones the app runs on.
- Give the landing page its address, links to both stores, the terms, the privacy policy and a contact. Until
  the stores have Tact, it says so. Check that the app does everything the page describes, such as "Still on?"
  on the day of a date, blocking and reporting.
