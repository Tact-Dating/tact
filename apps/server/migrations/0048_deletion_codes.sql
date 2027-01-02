-- Codes for people who ask by email to delete their account. Whoever sends one back has the phone
-- or the mailbox that the account signs in with. Only the newest one of an account counts.
CREATE TABLE deletion_codes (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  -- Scrambled, together with the login it was sent to.
  code TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX deletion_codes_sent_at ON deletion_codes (sent_at);
