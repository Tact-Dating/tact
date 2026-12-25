-- When they went on to the next person without a like. NULL if they never got to this one.
ALTER TABLE feed ADD COLUMN skipped_at INTEGER;
