-- Per-user credit wallet.
--
-- Two tables on purpose: credit_accounts holds the current balance for fast reads and atomic
-- updates, while credit_transactions is an append-only ledger - every grant, spend, refund and
-- adjustment is one immutable row recording the delta and the resulting balance. The ledger is the
-- audit trail ("why do I have this many credits?") and the balance is the running total; a correct
-- balance can always be reconstructed by summing the ledger.
CREATE TABLE credit_accounts
(
    id         UUID PRIMARY KEY,
    user_id    UUID        NOT NULL,
    balance    BIGINT      NOT NULL DEFAULT 0,
    version    BIGINT      NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_credit_account_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ux_credit_account_user UNIQUE (user_id),
    CONSTRAINT ck_credit_account_balance_non_negative CHECK (balance >= 0)
);

CREATE TABLE credit_transactions
(
    id            UUID PRIMARY KEY,
    user_id       UUID        NOT NULL,
    delta         BIGINT      NOT NULL,
    balance_after BIGINT      NOT NULL,
    reason        VARCHAR(48) NOT NULL,
    metadata      TEXT,
    created_at    TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_credit_transaction_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_credit_transaction_user ON credit_transactions (user_id, created_at DESC);
