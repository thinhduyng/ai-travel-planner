CREATE TABLE IF NOT EXISTS companion_blocks (
    blocker_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    blocked_alias text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_alias)
);

CREATE TABLE IF NOT EXISTS companion_reports (
    id text PRIMARY KEY,
    reporter_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    target_alias text NOT NULL,
    reason text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS companion_reports_reporter_idx
    ON companion_reports(reporter_id, created_at);
