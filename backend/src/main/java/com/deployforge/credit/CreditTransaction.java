package com.deployforge.credit;

import com.deployforge.common.jpa.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;

/**
 * One immutable entry in a user's credit ledger.
 *
 * <p>{@code delta} is positive for a grant and negative for a spend; {@code balanceAfter} records the
 * resulting balance so the history is self-describing without replaying every prior row.
 */
@Entity
@Table(name = "credit_transactions")
public class CreditTransaction extends BaseEntity {

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "delta", nullable = false)
    private long delta;

    @Column(name = "balance_after", nullable = false)
    private long balanceAfter;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason", nullable = false, length = 48)
    private CreditTransactionReason reason;

    @Column(name = "metadata")
    private String metadata;

    protected CreditTransaction() {}

    public CreditTransaction(
            UUID userId, long delta, long balanceAfter, CreditTransactionReason reason, String metadata) {
        this.userId = userId;
        this.delta = delta;
        this.balanceAfter = balanceAfter;
        this.reason = reason;
        this.metadata = metadata;
    }

    public UUID getUserId() {
        return userId;
    }

    public long getDelta() {
        return delta;
    }

    public long getBalanceAfter() {
        return balanceAfter;
    }

    public CreditTransactionReason getReason() {
        return reason;
    }

    public String getMetadata() {
        return metadata;
    }
}
