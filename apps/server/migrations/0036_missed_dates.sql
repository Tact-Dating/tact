-- Dates to which only one of the two came, and what both say about it. Nothing is written here before
-- the one who waited says so. The chat has only the last date, and it can be over by the next day.
CREATE TABLE missed_dates (
  date_id TEXT PRIMARY KEY,
  about_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- NULL once they have deleted their account. That someone was missing stays true.
  said_by TEXT REFERENCES "user" ("id") ON DELETE SET NULL,
  starts_at INTEGER NOT NULL,
  place TEXT NOT NULL,
  -- When the phone of the one who waited was at the place: at first, and when they said it.
  here_at INTEGER NOT NULL,
  said_at INTEGER NOT NULL,
  -- When the other one left the chat instead of coming. NULL otherwise.
  left_at INTEGER,
  -- What the other one says: 'missed', 'wasThere', 'calledOff' or 'notSafe'.
  answer TEXT,
  answered_at INTEGER,
  -- 1 or 0. NULL before the answer, and after it while a moderator has to decide.
  counts INTEGER,
  decision_id TEXT
);
CREATE INDEX missed_dates_about_id ON missed_dates (about_id);
CREATE INDEX missed_dates_said_by ON missed_dates (said_by);

-- The three are only for 'noMessages', in milliseconds. While the pause runs, paused_until is set.
-- Before that, and while an appeal waits, pause_left says what is left of it.
ALTER TABLE decisions ADD COLUMN pause_lasts INTEGER;
ALTER TABLE decisions ADD COLUMN pause_left INTEGER;
ALTER TABLE decisions ADD COLUMN paused_until INTEGER;
-- When the date began, for 'missedDate' and 'noMessages'.
ALTER TABLE decisions ADD COLUMN missed_at INTEGER;
-- When the person first knew of it. Unlike read_at and appealed_at, it never moves.
ALTER TABLE decisions ADD COLUMN known_at INTEGER;
CREATE INDEX decisions_paused_until ON decisions (about_id, paused_until)
  WHERE paused_until IS NOT NULL;
