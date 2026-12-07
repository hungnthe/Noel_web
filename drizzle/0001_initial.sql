CREATE TABLE IF NOT EXISTS plays (
  token TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  birth_year INTEGER NOT NULL,
  prize_id TEXT NOT NULL,
  prize_name TEXT NOT NULL,
  prize_index INTEGER NOT NULL,
  claim_code TEXT NOT NULL UNIQUE,
  psid TEXT,
  ad_id TEXT,
  ad_source TEXT CHECK (ad_source IN ('url', 'messenger')),
  created_at INTEGER NOT NULL,
  message_status TEXT NOT NULL DEFAULT 'pending' CHECK (message_status IN ('pending', 'sending', 'sent', 'failed')),
  message_attempt_at INTEGER,
  message_sent_at INTEGER
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS plays_recent ON plays (created_at DESC);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ad_referrals (
  psid TEXT PRIMARY KEY NOT NULL,
  ad_id TEXT NOT NULL,
  seen_at INTEGER NOT NULL
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS admin_failures (
  client TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL,
  until INTEGER NOT NULL
);
