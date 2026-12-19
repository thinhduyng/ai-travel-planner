ALTER TABLE accounts
    ADD COLUMN role text NOT NULL DEFAULT 'member'
    CHECK (role IN ('member', 'business', 'admin'));
