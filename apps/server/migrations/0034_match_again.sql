-- Set when the chat of a match has ended: the two are not shown to each other before this. Then the
-- row is deleted, and they are like people who never met.
ALTER TABLE matches ADD COLUMN rests_until INTEGER;
CREATE INDEX matches_rests_until ON matches (rests_until) WHERE rests_until IS NOT NULL;

-- 1 when the other person was the one who said goodbye. A diamond doesn't get around that.
ALTER TABLE ended_chats ADD COLUMN was_left INTEGER NOT NULL DEFAULT 0;

-- Chats that ended before there was a rest. A week later they can meet again too, but not by the
-- likes from before.
UPDATE matches SET rests_until = opened_at + 7 * 24 * 60 * 60 * 1000
WHERE opened_at IS NOT NULL AND chat_id NOT IN (SELECT id FROM chats);
DELETE FROM likes WHERE EXISTS (SELECT 1 FROM matches WHERE rests_until IS NOT NULL
  AND person_a = MIN(from_id, to_id) AND person_b = MAX(from_id, to_id));
