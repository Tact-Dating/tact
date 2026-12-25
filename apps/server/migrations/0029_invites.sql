-- The link someone sends to people who are not in Tact yet. There is one at a time.
CREATE TABLE invites (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  -- Null while they have switched it off.
  code TEXT UNIQUE,
  made_at INTEGER NOT NULL,
  -- How many have joined with this code. Nobody is told.
  joined INTEGER NOT NULL DEFAULT 0
);

-- Who joined with whose link, and whether they want the other one to know.
CREATE TABLE invited (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  inviter_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  -- "hello" or "private". Null until they have answered.
  answer TEXT,
  answered_at INTEGER
);
CREATE INDEX invited_inviter_id ON invited (inviter_id);

-- So that nobody finds a stranger by trying codes.
ALTER TABLE profiles ADD COLUMN invite_tries INTEGER NOT NULL DEFAULT 0;
