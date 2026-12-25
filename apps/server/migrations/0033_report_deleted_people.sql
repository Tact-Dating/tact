-- Someone who deleted the account can still be reported while there is a copy of the profile, so
-- `other_id` is not tied to the account any more. SQLite can't change that in place.
CREATE TABLE new_ended_chats (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  other_id TEXT NOT NULL,
  -- The other person's name, as the chat showed it.
  name TEXT NOT NULL,
  -- 1 when this person opened the chat with a note that got no answer.
  unanswered INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, other_id)
);
INSERT INTO new_ended_chats (user_id, other_id, name, unanswered, ended_at)
SELECT user_id, other_id, name, unanswered, ended_at FROM ended_chats;
DROP TABLE ended_chats;
ALTER TABLE new_ended_chats RENAME TO ended_chats;
CREATE INDEX ended_chats_other_id ON ended_chats (other_id);
CREATE INDEX ended_chats_ended_at ON ended_chats (ended_at);
