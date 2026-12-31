package com.deployforge.credit;

import com.deployforge.common.jpa.AuditedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.util.UUID;

/**
 * A single user's credit balance.
 *
 * <p>The running total lives here for fast reads and atomic updates; the full history is in
 * {@link CreditTransaction}. An optimistic {@code @Version} guards against two concurrent spends both
 * reading the same balance and overdrawing the account.
 */
@Entity
@Table(name = "credit_accounts")
public class CreditAccount extends AuditedEntity {

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "balance", nullable = false)
    private long balance;

    @Version
    @Column(name = "version")
    private long version;

    protected CreditAccount() {}

    public CreditAccount(UUID userId) {
        this.userId = userId;
        this.balance = 0;
    }

    public UUID getUserId() {
        return userId;
    }

    public long getBalance() {
        return balance;
    }

    void credit(long amount) {
        if (amount < 0) {
            throw new IllegalArgumentException("credit amount must be non-negative");
        }
        this.balance += amount;
    }

    void debit(long amount) {
        if (amount < 0) {
            throw new IllegalArgumentException("debit amount must be non-negative");
        }
        if (amount > balance) {
            throw new IllegalStateException("insufficient balance");
        }
        this.balance -= amount;
    }
}
