-- What the AI thinks of a photo or video, and what a moderator decided without knowing it. Only a
-- test server writes here. The two are compared, so the picture itself isn't kept for it.
CREATE TABLE ai_opinions (
  photo_id TEXT PRIMARY KEY,
  is_video INTEGER NOT NULL,
  -- Its two words, like 'ADULT FINE', or 'NO ANSWER'.
  said TEXT NOT NULL,
  -- What would have happened: 'shown', 'blurred', 'refused', or 'checking' for a moderator.
  verdict TEXT NOT NULL,
  asked_at INTEGER NOT NULL,
  -- NULL until a moderator has decided. The first decision counts.
  person TEXT,
  decided_by TEXT,
  decided_at INTEGER
);
