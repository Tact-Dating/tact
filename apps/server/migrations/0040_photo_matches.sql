-- When the phone of the owner found the face from the face check in this photo. Nothing says that it
-- didn't. The photo's row goes when the photo is removed or replaced, and this goes with it.
ALTER TABLE photos ADD COLUMN matched_at INTEGER;
-- Like app_proof of a face check.
ALTER TABLE photos ADD COLUMN match_proof TEXT;
