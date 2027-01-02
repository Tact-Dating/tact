-- What went wrong in the app on people's phones, each error once a day. It never says whose phone
-- it was, and no time, because that could be compared with other times.
CREATE TABLE app_errors (
  -- Made from everything but the screen and the system, so the same error has the same id.
  id TEXT NOT NULL,
  -- Since 1970.
  day INTEGER NOT NULL,
  times INTEGER NOT NULL,
  -- `AppError` in JSON, as it came the last time on that day.
  error TEXT NOT NULL,
  PRIMARY KEY (id, day)
) WITHOUT ROWID;
CREATE INDEX app_errors_day ON app_errors (day);

-- How many came on a day, because anyone can send them.
CREATE TABLE app_error_days (day INTEGER PRIMARY KEY, errors INTEGER NOT NULL);
