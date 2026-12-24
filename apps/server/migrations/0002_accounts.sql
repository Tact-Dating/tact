-- The first four tables belong to Better Auth, which reads and writes them
-- through these exact names. "email", "name" and "image" are never filled with
-- anything real: see src/accounts/Auth.ts.
CREATE TABLE "user" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE TABLE "session" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "expiresAt" DATE NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);
CREATE INDEX "session_userId_idx" ON "session" ("userId");

-- One row for each way to sign in. "providerId" is google, apple or phone.
CREATE TABLE "account" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  -- Ours. Partly hidden, for the settings: "+48 ••• ••• 123".
  "label" TEXT NOT NULL,
  -- Ours. The scrambled email of a Google or Apple login, to notice when the
  -- same person comes back in another way.
  "emailHash" TEXT,
  -- One login opens one account, and an account has one login of each kind.
  UNIQUE ("providerId", "accountId"),
  UNIQUE ("userId", "providerId")
);
CREATE INDEX "account_emailHash_idx" ON "account" ("emailHash");

CREATE TABLE "verification" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");

-- What people told us in sign-up. A step that is not done yet is NULL.
CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  -- Whose rules, texts and checks apply. Not the region, which says where data is.
  country TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  birth_date TEXT,
  name TEXT,
  sex TEXT,
  -- A JSON list, like ["woman","man"].
  wants_to_meet TEXT
);

-- Proof of what people agreed to, and which version of the words they saw.
CREATE TABLE consents (
  user_id TEXT NOT NULL,
  about TEXT NOT NULL,
  version INTEGER NOT NULL,
  given_at INTEGER NOT NULL,
  withdrawn_at INTEGER,
  PRIMARY KEY (user_id, about, given_at)
);

-- Texts we sent. Numbers, addresses and codes are scrambled.
CREATE TABLE phone_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  address TEXT,
  sent_at INTEGER NOT NULL,
  code TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  used_at INTEGER
);
CREATE INDEX phone_codes_phone ON phone_codes (phone, id);
CREATE INDEX phone_codes_address ON phone_codes (address, id);
CREATE INDEX phone_codes_sent_at ON phone_codes (sent_at);

-- Disconnected logins, scrambled. Until then they open no other account.
CREATE TABLE released_logins (
  login TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  until INTEGER NOT NULL
);

-- Set after someone confirmed it's them. Allows one change to the logins.
CREATE TABLE confirmations (
  session_id TEXT PRIMARY KEY REFERENCES "session" ("id") ON DELETE CASCADE,
  confirmed_with TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
