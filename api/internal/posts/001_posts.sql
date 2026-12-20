CREATE TABLE IF NOT EXISTS posts (
    id text PRIMARY KEY,
    actor_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('moment', 'promotion')),
    text_body text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending', 'approved')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS posts_feed_idx ON posts(status, created_at, id);
CREATE INDEX IF NOT EXISTS posts_actor_idx ON posts(actor_id, created_at);
