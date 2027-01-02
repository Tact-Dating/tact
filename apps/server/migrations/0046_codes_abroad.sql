-- Texts to other countries cost more, so they have a daily limit of their own.
ALTER TABLE phone_codes ADD COLUMN is_abroad INTEGER NOT NULL DEFAULT 0;
