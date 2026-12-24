-- What people picked about each other after a date. Nobody ever sees a single pick.
CREATE TABLE badge_picks (
  receiver_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- Only there so that one person counts once. The pick stays when they leave.
  giver_id TEXT REFERENCES "user" ("id") ON DELETE SET NULL,
  badge TEXT NOT NULL,
  -- Days after the date, so that a new badge doesn't point to the last person met.
  counts_from INTEGER NOT NULL,
  UNIQUE (receiver_id, badge, giver_id)
);
CREATE INDEX badge_picks_giver_id ON badge_picks (giver_id);

-- A JSON list of the badges that someone doesn't want to show.
ALTER TABLE profiles ADD COLUMN hidden_badges TEXT NOT NULL DEFAULT '[]';
