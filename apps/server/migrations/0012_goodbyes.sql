-- Who said goodbye and left. The chat is only listed for the other person then, until
-- they have read it or "ends_at" is over.
ALTER TABLE chats ADD COLUMN left_by TEXT;
