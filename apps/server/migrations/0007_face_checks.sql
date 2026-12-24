-- Who passed the face check. Nothing about the face itself ever gets here. No
-- row means that someone has not done the check yet.
CREATE TABLE face_checks (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  passed_at INTEGER,
  -- Which check it was, to find these people if a stronger one replaces it.
  passed_with TEXT,
  -- Set while a moderator waits for a new check. Passing it clears this.
  asked_again_at INTEGER
);
