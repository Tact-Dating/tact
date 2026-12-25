-- What the person was looking at when they reported someone, in JSON. NULL when they were not
-- on a profile. Deleted together with the other copies.
ALTER TABLE reports ADD COLUMN page TEXT;
