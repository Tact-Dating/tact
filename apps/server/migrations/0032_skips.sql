-- When they went on to the next person without a like. NULL if they never got to this one.
ALTER TABLE feed ADD COLUMN skipped_at INTEGER;

-- To count in how many feeds someone is today.
CREATE INDEX feed_shown_id_added_at ON feed (shown_id, added_at);
DROP INDEX feed_shown_id;
