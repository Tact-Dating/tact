-- What moderators decided about people. Not tied to the accounts, like the reports.
CREATE TABLE decisions (
  id TEXT PRIMARY KEY,
  about_id TEXT NOT NULL,
  -- 'warning', 'faceCheck', 'photo' or 'closed'.
  measure TEXT NOT NULL,
  rule TEXT NOT NULL,
  note TEXT NOT NULL,
  -- Only for 'photo'.
  photo_id TEXT,
  decided_at INTEGER NOT NULL,
  decided_by TEXT NOT NULL,
  -- NULL until the person has seen it. An answered appeal makes it news again.
  read_at INTEGER,
  appeal_reason TEXT,
  appeal_note TEXT,
  appealed_at INTEGER,
  -- NULL while the appeal waits. 1 when the decision was wrong.
  reversed INTEGER,
  answered_at INTEGER,
  answered_by TEXT
);
CREATE INDEX decisions_about_id ON decisions (about_id);
CREATE INDEX decisions_appealed_at ON decisions (appealed_at) WHERE appealed_at IS NOT NULL;

-- What moderators opened and decided. The server only adds to it, and deletes after 3 years.
CREATE TABLE moderation_log (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  moderator TEXT NOT NULL,
  did TEXT NOT NULL,
  about_id TEXT NOT NULL,
  outcome TEXT NOT NULL
);

-- NULL when a moderator found nothing wrong, and while the report is open.
ALTER TABLE reports ADD COLUMN decision_id TEXT;
-- When the person who sent the report has read what we decided.
ALTER TABLE reports ADD COLUMN read_at INTEGER;
-- Copies of the photos and the video, in JSON. The pictures are kept under the report's id.
ALTER TABLE reports ADD COLUMN files TEXT NOT NULL DEFAULT '[]';
-- The dates that the two asked each other for, in JSON.
ALTER TABLE reports ADD COLUMN dates TEXT NOT NULL DEFAULT '[]';
-- Material for the authorities. Moderators no longer see it, and nothing deletes it.
ALTER TABLE reports ADD COLUMN locked_at INTEGER;
-- The copies are deleted 90 days after the case ends. The rest stays for 3 years.
ALTER TABLE reports ADD COLUMN copies_deleted_at INTEGER;

-- The decision that closed the account. NULL for everyone else.
ALTER TABLE profiles ADD COLUMN closed_by TEXT;

-- Scrambled logins and emails of closed accounts, so that they can't open another one.
CREATE TABLE banned_logins (
  login TEXT NOT NULL,
  user_id TEXT NOT NULL,
  until INTEGER NOT NULL,
  PRIMARY KEY (login, user_id)
);
