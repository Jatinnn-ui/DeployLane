-- A single user may authenticate through more than one provider (GitHub, Google, ...).
-- Each row is one external identity linked to exactly one platform user. The pair
-- (provider, provider_user_id) is the immutable identity key GitHub/Google guarantee; emails
-- and usernames can change and must never be used for lookups.
CREATE TABLE auth_identities
(
    id               UUID PRIMARY KEY,
    user_id          UUID         NOT NULL,
    provider         VARCHAR(32)  NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,
    email            VARCHAR(320),
    created_at       TIMESTAMPTZ  NOT NULL,
    updated_at       TIMESTAMPTZ  NOT NULL,
    CONSTRAINT fk_auth_identity_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ux_auth_identity_provider UNIQUE (provider, provider_user_id)
);

CREATE INDEX ix_auth_identity_user ON auth_identities (user_id);

-- Backfill the existing GitHub users as GITHUB identities so every current account keeps a
-- row in the new identity model. github_user_id is non-null for all accounts created before V3.
INSERT INTO auth_identities (id, user_id, provider, provider_user_id, email, created_at, updated_at)
SELECT gen_random_uuid(),
       u.id,
       'GITHUB',
       u.github_user_id::text,
       u.email,
       u.created_at,
       u.updated_at
FROM users u
WHERE u.github_user_id IS NOT NULL;
