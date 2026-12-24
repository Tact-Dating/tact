-- Set when the account is deleted. Until then we can still show that someone
-- agreed. The row names only the account's random id, not a login.
ALTER TABLE consents ADD COLUMN keep_until INTEGER;
