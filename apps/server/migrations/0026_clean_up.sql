-- One row: when every job of the hourly clean-up last worked. It starts with now, so that
-- a new server is not late before its first hour is over.
CREATE TABLE clean_up (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  all_done_at INTEGER NOT NULL
);
INSERT INTO clean_up (id, all_done_at) VALUES (1, unixepoch() * 1000);
