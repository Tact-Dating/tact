-- Locked copies of ended chats, for reports. What was said is in R2, encrypted. Not tied to the
-- accounts, like the reports.
CREATE TABLE chat_copies (
  chat_id TEXT PRIMARY KEY,
  person_a TEXT NOT NULL,
  person_b TEXT NOT NULL,
  -- Where its files are in R2. It starts with the day on which they go, see ChatCopies.ts.
  folder TEXT NOT NULL,
  ended_at INTEGER NOT NULL,
  -- Comes closer when one of the two withdraws the consent.
  delete_at INTEGER NOT NULL,
  -- While a case needs it, nothing deletes it.
  held_at INTEGER,
  held_by TEXT,
  held_because TEXT
);
CREATE INDEX chat_copies_person_a ON chat_copies (person_a);
CREATE INDEX chat_copies_person_b ON chat_copies (person_b);
CREATE INDEX chat_copies_delete_at ON chat_copies (delete_at) WHERE held_at IS NULL;
