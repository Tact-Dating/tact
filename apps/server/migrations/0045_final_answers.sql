-- The decision of the moderator who refused a photo or video. NULL when only the check did.
ALTER TABLE photos ADD COLUMN decision_id TEXT;

UPDATE photos SET decision_id = (
  SELECT id FROM decisions WHERE photo_id = photos.id AND measure = 'photo'
  ORDER BY decided_at DESC LIMIT 1
) WHERE state IN ('refused', 'asked');

-- Whoever asked again before there were appeals has asked for the last look already.
UPDATE decisions SET appealed_at = decided_at, appeal_reason = 'other', appeal_note = ''
WHERE appealed_at IS NULL AND id IN (SELECT decision_id FROM photos WHERE state = 'asked');

-- What a photo looked like that a moderator took down, in 256 bits. The photo can't be made
-- from it, and it says nothing about faces.
CREATE TABLE fingerprints (
  decision_id TEXT PRIMARY KEY,
  -- 64 hexadecimal digits.
  fingerprint TEXT NOT NULL,
  taken_down_at INTEGER NOT NULL
);
