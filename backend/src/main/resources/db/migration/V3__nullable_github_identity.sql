-- Make the GitHub identity optional so users can sign in with other providers (e.g. Google)
-- without ever having a GitHub account. The real identity now lives in auth_identities (V4);
-- these columns remain as a convenient denormalised copy of the GitHub handle for users who
-- have connected one.
--
-- In PostgreSQL a UNIQUE constraint permits multiple NULLs, so dropping NOT NULL on
-- github_user_id keeps ux_users_github_user_id valid for Google-only accounts.
ALTER TABLE users
    ALTER COLUMN github_user_id DROP NOT NULL;

ALTER TABLE users
    ALTER COLUMN github_username DROP NOT NULL;
