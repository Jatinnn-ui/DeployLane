-- Referral program.
--
-- Every user owns a short, shareable referral code. When a brand-new user signs up through a link
-- carrying someone's code, both sides are rewarded once. The referrals table is the record of who
-- brought in whom; the UNIQUE on referee_user_id enforces the "a user can only be referred once"
-- rule at the database level, not just in application code.

ALTER TABLE users
    ADD COLUMN referral_code VARCHAR(16);

-- Give every existing account a code so they can share immediately. md5 over the id plus a random
-- salt is collision-safe enough for an 8-char slice across any realistic user count; the UNIQUE
-- index added afterwards is the real guarantee.
UPDATE users
SET referral_code = substr(md5(id::text || random()::text), 1, 8)
WHERE referral_code IS NULL;

ALTER TABLE users
    ADD CONSTRAINT ux_users_referral_code UNIQUE (referral_code);

CREATE TABLE referrals
(
    id               UUID PRIMARY KEY,
    referrer_user_id UUID        NOT NULL,
    referee_user_id  UUID        NOT NULL,
    code             VARCHAR(16) NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_referral_referrer FOREIGN KEY (referrer_user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_referral_referee FOREIGN KEY (referee_user_id) REFERENCES users (id) ON DELETE CASCADE,
    -- A user can be referred at most once, ever.
    CONSTRAINT ux_referral_referee UNIQUE (referee_user_id)
);

CREATE INDEX ix_referral_referrer ON referrals (referrer_user_id);
