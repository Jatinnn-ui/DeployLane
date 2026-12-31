-- Subscription tier per user. Only FREE is live today; paid tiers are defined in code and marked
-- "coming soon". This is a single denormalised column rather than a billing table because, until
-- payments exist, there is nothing else to store - no period, provider id or renewal date. When
-- payments arrive a separate subscriptions table is added and this column becomes the cheap
-- "current tier" cache.
ALTER TABLE users
    ADD COLUMN plan VARCHAR(32) NOT NULL DEFAULT 'FREE';
