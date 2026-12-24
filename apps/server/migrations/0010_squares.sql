-- The square of the map someone was last in, about a kilometer wide. The phone works
-- it out, so the exact place never gets here. Both are NULL without a location.
ALTER TABLE profiles ADD COLUMN square_north INTEGER;
ALTER TABLE profiles ADD COLUMN square_east INTEGER;
-- In kilometers. The highest one stands for any distance.
ALTER TABLE profiles ADD COLUMN max_distance INTEGER NOT NULL DEFAULT 50;
