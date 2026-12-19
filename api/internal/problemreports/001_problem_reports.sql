CREATE TABLE IF NOT EXISTS problem_reports (
    id text PRIMARY KEY,
    actor_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    run_id text NOT NULL,
    category text NOT NULL CHECK (category IN ('agent_error', 'invalid_schedule', 'wrong_place', 'other')),
    details text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS problem_reports_actor_idx ON problem_reports(actor_id, created_at);
CREATE INDEX IF NOT EXISTS problem_reports_run_idx ON problem_reports(run_id, created_at);
