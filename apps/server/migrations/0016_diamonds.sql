-- Every change to someone's diamonds. The balance is the sum, so it can't drift.
CREATE TABLE diamonds (
  -- "bought" or "note".
  why TEXT NOT NULL,
  -- The purchase, or the note together with who it is for. The same one counts once.
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- Above 0 for bought ones, below 0 for spent ones.
  amount INTEGER NOT NULL,
  changed_at INTEGER NOT NULL,
  PRIMARY KEY (why, id)
);
CREATE INDEX diamonds_user_id ON diamonds (user_id);

-- Set when a note opened the chat instead of two likes: the "id" of the diamond spent on it.
ALTER TABLE matches ADD COLUMN note_id TEXT;

-- Who opened the chat with a note, for as long as it has no answer.
ALTER TABLE chats ADD COLUMN note_from TEXT;
