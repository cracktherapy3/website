-- Cloudflare D1 schema for the ask-me-anything inbox
-- Run once:
--   npx wrangler d1 execute <YOUR_DB_NAME> --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  drawing TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_questions_created_at ON questions(created_at DESC);
