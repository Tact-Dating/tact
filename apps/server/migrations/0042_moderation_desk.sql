-- What a moderator decided, for the five minutes in which they can take it back. Then the
-- server does it, and the row goes.
CREATE TABLE waiting_decisions (
  id TEXT PRIMARY KEY,
  about_id TEXT NOT NULL,
  moderator TEXT NOT NULL,
  -- In JSON: which question, and the answer.
  answer TEXT NOT NULL,
  decided_at INTEGER NOT NULL,
  begins_at INTEGER NOT NULL
);

-- Whose material is locked for the police, until somebody has told them.
CREATE TABLE locked_people (
  about_id TEXT PRIMARY KEY,
  -- The one that closed the account.
  decision_id TEXT,
  locked_at INTEGER NOT NULL,
  locked_by TEXT NOT NULL,
  -- Out of the way until then.
  remind_at INTEGER,
  reported_at INTEGER
);
INSERT INTO locked_people (about_id, locked_at, locked_by)
  SELECT about_id, MIN(locked_at),
    COALESCE((SELECT moderator FROM moderation_log
      WHERE moderation_log.about_id = reports.about_id AND did = 'lockedMaterial' LIMIT 1), '')
  FROM reports WHERE locked_at IS NOT NULL GROUP BY about_id;
