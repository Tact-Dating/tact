-- Which chats a person has. The messages live only in the chat's Durable Object.
CREATE TABLE chats (
  id TEXT PRIMARY KEY,
  person_a TEXT NOT NULL,
  name_a TEXT NOT NULL,
  person_b TEXT NOT NULL,
  name_b TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  -- NULL once both people agreed to keep the chat.
  ends_at INTEGER
);

CREATE INDEX chats_person_a ON chats (person_a);
CREATE INDEX chats_person_b ON chats (person_b);
