-- The one video of a profile is a row in "photos" too, so whatever happens to photos
-- happens to it. Only the columns below say more about it. Its place means nothing.
ALTER TABLE photos ADD COLUMN kind TEXT NOT NULL DEFAULT 'photo';
ALTER TABLE photos ADD COLUMN topic TEXT;
ALTER TABLE photos ADD COLUMN seconds INTEGER;
-- In bytes. Phones load a video in parts, and ask how long it is first.
ALTER TABLE photos ADD COLUMN length INTEGER;
