-- What people say about themselves. NULL or an empty text means not answered.
ALTER TABLE profiles ADD COLUMN look TEXT NOT NULL DEFAULT 'burgundy';
ALTER TABLE profiles ADD COLUMN line TEXT NOT NULL DEFAULT '';
-- JSON lists, like ["humor","dancing"].
ALTER TABLE profiles ADD COLUMN tastes TEXT NOT NULL DEFAULT '[]';
ALTER TABLE profiles ADD COLUMN languages TEXT NOT NULL DEFAULT '[]';
ALTER TABLE profiles ADD COLUMN here_for TEXT;
ALTER TABLE profiles ADD COLUMN drinking TEXT;
ALTER TABLE profiles ADD COLUMN height INTEGER;
ALTER TABLE profiles ADD COLUMN shows_sign INTEGER NOT NULL DEFAULT 0;
-- When they went through all of it for the first time. Nobody sees them before.
ALTER TABLE profiles ADD COLUMN set_up_at INTEGER;
-- How many photos they added on that day, like "2026-12-24".
ALTER TABLE profiles ADD COLUMN photo_day TEXT;
ALTER TABLE profiles ADD COLUMN photo_count INTEGER NOT NULL DEFAULT 0;

-- The pictures themselves are in the person's TactPhotos Durable Object.
CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  -- The lowest one is the main photo. The numbers can have gaps.
  place INTEGER NOT NULL,
  state TEXT NOT NULL,
  added_at INTEGER NOT NULL
);
CREATE INDEX photos_user_id ON photos (user_id, place);

-- Pictures that have to go once their row above is gone. Written before that row is
-- deleted, and kept until the Durable Object has really deleted the picture.
CREATE TABLE photo_files_to_delete (
  photo_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL
);
