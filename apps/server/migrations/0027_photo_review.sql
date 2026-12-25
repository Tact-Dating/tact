-- Photos and round videos from chats that wait for a moderator. The files are in the chats. A
-- row goes when somebody has decided, or together with the chat.
CREATE TABLE chat_files (
  -- The one of the message.
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  -- The message in JSON, with an address that works only for moderators.
  message TEXT NOT NULL,
  added_at INTEGER NOT NULL
);
CREATE INDEX chat_files_chat_id ON chat_files (chat_id);
CREATE INDEX chat_files_user_id ON chat_files (user_id);

-- When a photo or video on a profile was refused. It is deleted once it is too late to ask for
-- another look.
ALTER TABLE photos ADD COLUMN refused_at INTEGER;
UPDATE photos SET refused_at = added_at WHERE state = 'refused';

-- What moderators can change on a test server, like who looks at new photos.
CREATE TABLE test_settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
