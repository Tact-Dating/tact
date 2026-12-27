-- A face check that someone has begun. The code goes to their phone and comes back once, when
-- they have passed. A new try replaces it.
CREATE TABLE face_check_starts (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  code TEXT NOT NULL,
  started_at INTEGER NOT NULL
);
