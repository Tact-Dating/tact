-- The last time someone used the app. NULL until they open it again.
ALTER TABLE profiles ADD COLUMN last_active_at INTEGER;
-- Who sees them: everyone, withoutPhotos or nobody.
ALTER TABLE profiles ADD COLUMN seen_by TEXT NOT NULL DEFAULT 'everyone';
-- Who they want in their own feed. The highest age stands for everyone above it too.
ALTER TABLE profiles ADD COLUMN min_age INTEGER NOT NULL DEFAULT 18;
ALTER TABLE profiles ADD COLUMN max_age INTEGER NOT NULL DEFAULT 60;
CREATE INDEX profiles_last_active_at ON profiles (last_active_at);

-- Who was put into whose feed, and when for the last time.
CREATE TABLE feed (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  shown_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  added_at INTEGER NOT NULL,
  -- The order among those added at the same time.
  place INTEGER NOT NULL,
  PRIMARY KEY (user_id, shown_id)
);
CREATE INDEX feed_shown_id ON feed (shown_id);
CREATE INDEX feed_added_at ON feed (added_at);

CREATE TABLE likes (
  from_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  liked_at INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX likes_to_id ON likes (to_id);
CREATE INDEX likes_liked_at ON likes (liked_at);

-- Two people who liked each other. "person_a" has the lower id, so that there is
-- only one row, and only one chat, when both hearts arrive at the same moment.
CREATE TABLE matches (
  person_a TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  person_b TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  chat_id TEXT NOT NULL,
  matched_at INTEGER NOT NULL,
  -- NULL until the chat is really open. Liking again then tries once more.
  opened_at INTEGER,
  PRIMARY KEY (person_a, person_b)
);
CREATE INDEX matches_person_b ON matches (person_b);
CREATE INDEX matches_matched_at ON matches (matched_at);
