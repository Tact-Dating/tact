-- Who doesn't want to see whom. It works in both directions.
CREATE TABLE blocks (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- Only set when the two had a chat. The feed never shows a name.
  name TEXT,
  blocked_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, blocked_id)
);
CREATE INDEX blocks_blocked_id ON blocks (blocked_id);

-- What people told us about others. Not tied to the accounts on purpose: nobody gets
-- rid of a report by deleting their account. It holds no login, only the random ids.
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL,
  about_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  -- In their own words. Can be empty.
  note TEXT NOT NULL,
  reported_at INTEGER NOT NULL,
  -- Copies in JSON, because the profile can change and the chat is deleted.
  profile TEXT NOT NULL,
  messages TEXT NOT NULL,
  -- NULL until a moderator has decided.
  closed_at INTEGER
);
CREATE INDEX reports_about_id ON reports (about_id);
-- One person has only one open report about another.
CREATE UNIQUE INDEX reports_open ON reports (from_id, about_id) WHERE closed_at IS NULL;
