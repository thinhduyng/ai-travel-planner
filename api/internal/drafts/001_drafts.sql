CREATE TABLE IF NOT EXISTS drafts (
 id text PRIMARY KEY, group_id text NOT NULL REFERENCES groups(id), owner_id text NOT NULL,
 state text NOT NULL, version bigint NOT NULL, candidates jsonb NOT NULL, pinned jsonb NOT NULL,
 removed jsonb NOT NULL, stops jsonb NOT NULL, result jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS draft_plans (
 id text PRIMARY KEY, draft_id text NOT NULL UNIQUE REFERENCES drafts(id), group_id text NOT NULL REFERENCES groups(id),
 version bigint NOT NULL, stops jsonb NOT NULL, result jsonb NOT NULL
);
ALTER TABLE drafts ADD COLUMN IF NOT EXISTS run_id text NOT NULL DEFAULT '';
ALTER TABLE draft_plans ADD COLUMN IF NOT EXISTS run_id text NOT NULL DEFAULT '';
