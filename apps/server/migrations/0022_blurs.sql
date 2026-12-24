-- The colors of a photo or of the first picture of a video, very blurred. NULL for those
-- from before phones made them.
ALTER TABLE photos ADD COLUMN blur TEXT;
