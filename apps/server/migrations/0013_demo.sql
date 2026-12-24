-- The account of the store reviewers and the made-up people it meets. They only
-- see each other, and real people never see them.
ALTER TABLE profiles ADD COLUMN demo INTEGER NOT NULL DEFAULT 0;
