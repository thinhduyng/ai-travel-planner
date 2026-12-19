CREATE TABLE IF NOT EXISTS companion_preferences (
    account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    public_alias text NOT NULL UNIQUE,
    opted_in boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS companion_preferences_opted_idx
    ON companion_preferences(opted_in, public_alias);
