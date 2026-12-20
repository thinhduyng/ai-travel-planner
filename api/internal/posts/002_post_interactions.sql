CREATE TABLE IF NOT EXISTS post_likes (
    post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    actor_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, actor_id)
);

CREATE TABLE IF NOT EXISTS post_comments (
    id text PRIMARY KEY,
    post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    actor_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    text_body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS post_comments_feed_idx ON post_comments(post_id, created_at, id);
