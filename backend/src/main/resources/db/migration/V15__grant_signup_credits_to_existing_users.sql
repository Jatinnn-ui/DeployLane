-- Existing accounts predate the credit wallet. Give each one the same 500-credit
-- signup allowance used by the application default, and record it in the ledger.
-- New accounts continue to receive their allowance from UserProvisioningService.
WITH inserted_accounts AS (
    INSERT INTO credit_accounts (id, user_id, balance, version, created_at, updated_at)
    SELECT gen_random_uuid(), u.id, 500, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    FROM users u
    ON CONFLICT (user_id) DO NOTHING
    RETURNING user_id, balance
)
INSERT INTO credit_transactions (id, user_id, delta, balance_after, reason, metadata, created_at)
SELECT gen_random_uuid(), user_id, balance, balance, 'SIGNUP_GRANT',
       '{"source":"existing_account_migration"}', CURRENT_TIMESTAMP
FROM inserted_accounts
WHERE balance > 0;
