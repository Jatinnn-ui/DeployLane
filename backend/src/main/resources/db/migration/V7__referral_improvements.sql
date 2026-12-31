-- Referral upgrades: a lifecycle status and a record of what each side was actually paid.
--
-- Rewards are no longer paid the instant someone signs up - that invites fraud, where one person
-- creates throwaway accounts to farm bonuses. Instead a referral starts PENDING and only becomes
-- REWARDED when the referred user proves they are real by shipping their first deployment. The
-- credit amounts are stored on the row so the ledger and the referral record never drift apart.
ALTER TABLE referrals
    ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'PENDING';

ALTER TABLE referrals
    ADD COLUMN rewarded_at TIMESTAMPTZ;

ALTER TABLE referrals
    ADD COLUMN referrer_credits BIGINT NOT NULL DEFAULT 0;

ALTER TABLE referrals
    ADD COLUMN referee_credits BIGINT NOT NULL DEFAULT 0;

-- Any referral created before this migration was rewarded immediately under the old rules; mark
-- those as REWARDED so they are not paid a second time.
UPDATE referrals
SET status = 'REWARDED', rewarded_at = created_at
WHERE status = 'PENDING';
