-- Locked copies of the profiles of deleted accounts, for reports. What they looked like is in R2,
-- encrypted. Not tied to the accounts, which are gone.
CREATE TABLE profile_copies (
  user_id TEXT PRIMARY KEY,
  -- A JSON list of scrambled logins, to find the person someone asks about.
  logins TEXT NOT NULL,
  -- Where its files are in R2, see copyShelf.ts.
  folder TEXT NOT NULL,
  delete_at INTEGER NOT NULL,
  -- While a case needs it, nothing deletes it.
  held_at INTEGER,
  held_by TEXT,
  held_because TEXT
);
CREATE INDEX profile_copies_delete_at ON profile_copies (delete_at) WHERE held_at IS NULL;
