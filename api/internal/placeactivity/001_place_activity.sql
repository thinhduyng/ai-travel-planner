CREATE TABLE IF NOT EXISTS want_to_go (
    id text PRIMARY KEY,
    actor_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    place_id text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (actor_id, place_id)
);

CREATE TABLE IF NOT EXISTS place_check_ins (
    id text PRIMARY KEY,
    actor_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    place_id text NOT NULL,
    checked_in_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (actor_id, place_id)
);

CREATE TABLE IF NOT EXISTS place_reviews (
    id text PRIMARY KEY,
    actor_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    place_id text NOT NULL,
    stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
    review_text text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS want_to_go_actor_idx ON want_to_go(actor_id, created_at);
CREATE INDEX IF NOT EXISTS place_check_ins_actor_idx ON place_check_ins(actor_id, checked_in_at);
CREATE INDEX IF NOT EXISTS place_reviews_place_idx ON place_reviews(place_id, created_at);
