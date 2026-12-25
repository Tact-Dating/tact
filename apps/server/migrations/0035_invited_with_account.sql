-- People who are in Tact already can open the links of others too, and more than one of them.
CREATE TABLE invited_new (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  inviter_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- When they last opened the link.
  joined_at INTEGER NOT NULL,
  -- 1 for someone who had an account before. Those can meet in the feed whatever they answer.
  was_here INTEGER NOT NULL DEFAULT 0,
  -- "hello" or "private". Null until they have answered. "dismissed" when they said hello and the
  -- other one let them go.
  answer TEXT,
  answered_at INTEGER,
  PRIMARY KEY (user_id, inviter_id)
);
INSERT INTO invited_new (user_id, inviter_id, joined_at, answer, answered_at)
  SELECT user_id, inviter_id, joined_at, answer, answered_at FROM invited;
DROP TABLE invited;
ALTER TABLE invited_new RENAME TO invited;
CREATE INDEX invited_inviter_id ON invited (inviter_id);

-- The tries count for a day. Null when there were none since this column came.
ALTER TABLE profiles ADD COLUMN invite_tried_at INTEGER;
