CREATE TABLE groups (
    id text PRIMARY KEY,
    cap_vnd bigint NOT NULL CHECK (cap_vnd >= 0)
);

CREATE TABLE group_members (
    group_id text NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    member_id text NOT NULL,
    cap_vnd bigint CHECK (cap_vnd >= 0),
    PRIMARY KEY (group_id, member_id)
);
