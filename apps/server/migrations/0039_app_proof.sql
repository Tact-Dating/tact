-- Whether Apple said that the face check ran in our own app: "AppAttest", or why not. Empty for
-- checks from before, and where the server doesn't ask.
ALTER TABLE face_checks ADD COLUMN app_proof TEXT;
