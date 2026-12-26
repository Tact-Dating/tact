-- How people behave in chats and on dates, for the order of the feed. See "The hidden score" in the
-- README. Nothing here says who the other person was: the two of a chat get ids that don't match.
CREATE TABLE score_notes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- 'answered', 'ignored' or 'came', which means to a date.
  kind TEXT NOT NULL,
  noted_at INTEGER NOT NULL
);
CREATE INDEX score_notes_user_id ON score_notes (user_id, noted_at);
CREATE INDEX score_notes_noted_at ON score_notes (noted_at);

CREATE TABLE scores (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  -- Without the points for the last visit, which change by the hour.
  points INTEGER NOT NULL,
  -- What they are made of, in JSON.
  parts TEXT NOT NULL,
  -- What someone loses in the order because many people wait for their answer already.
  waiting INTEGER NOT NULL,
  worked_out_at INTEGER NOT NULL
);

-- People who don't want a score, which is their right. They get the same as everyone without one.
CREATE TABLE score_objections (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  objected_at INTEGER NOT NULL
);
