-- Agreed dates that someone cancelled less than a day before. Not those where they didn't feel safe,
-- which are written down nowhere. A row goes after 14 days.
CREATE TABLE late_cancels (
  date_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  starts_at INTEGER NOT NULL,
  cancelled_at INTEGER NOT NULL,
  -- Once it has led to a week without new dates. Then it counts no more.
  decision_id TEXT
);
CREATE INDEX late_cancels_user_id ON late_cancels (user_id);

-- When the cancelled dates would have begun, as JSON, for 'noDates'. That one has a pause too, which
-- begins at once and stops only new dates. NULL otherwise.
ALTER TABLE decisions ADD COLUMN cancelled TEXT;
