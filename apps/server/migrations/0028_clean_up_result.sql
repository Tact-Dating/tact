-- When the hourly clean-up last began, and which jobs failed then. No list means that it is
-- running, or stopped halfway.
ALTER TABLE clean_up ADD COLUMN began_at INTEGER;
ALTER TABLE clean_up ADD COLUMN failed TEXT;
