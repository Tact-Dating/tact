-- What the phones of this person show about new messages: onlyNew, withName or nothing.
ALTER TABLE profiles ADD COLUMN notify TEXT NOT NULL DEFAULT 'onlyNew';

-- Where Apple or Google reach a phone. Signing out deletes the session, and this with it.
CREATE TABLE push_addresses (
  session_id TEXT PRIMARY KEY REFERENCES "session" ("id") ON DELETE CASCADE,
  -- ios or android
  platform TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  language TEXT NOT NULL
);

-- What we show Apple and Google to send. Both want one to be used for a while, and
-- every chat runs on its own.
CREATE TABLE push_passes (
  service TEXT PRIMARY KEY,
  pass TEXT NOT NULL,
  made_at INTEGER NOT NULL
);
