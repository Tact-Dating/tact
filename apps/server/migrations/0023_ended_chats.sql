-- With whom someone had a chat that is over, so that they can still report that person. Nothing of
-- what was said is here. Deleted after 30 days.
CREATE TABLE ended_chats (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  other_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- The other person's name, as the chat showed it.
  name TEXT NOT NULL,
  -- 1 when this person opened the chat with a note that got no answer.
  unanswered INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, other_id)
);
CREATE INDEX ended_chats_other_id ON ended_chats (other_id);
CREATE INDEX ended_chats_ended_at ON ended_chats (ended_at);
