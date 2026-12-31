package com.deployforge.credit.dto;

import com.deployforge.credit.CreditTransaction;
import com.deployforge.credit.CreditTransactionReason;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Credit API payloads. */
public final class CreditDtos {

    private CreditDtos() {}

    /** The caller's balance plus a recent slice of their ledger. */
    public record CreditSummaryResponse(long balance, List<CreditTransactionResponse> recent) {}

    public record CreditTransactionResponse(
            UUID id,
            long delta,
            long balanceAfter,
            CreditTransactionReason reason,
            Instant createdAt) {

        public static CreditTransactionResponse from(CreditTransaction tx) {
            return new CreditTransactionResponse(
                    tx.getId(), tx.getDelta(), tx.getBalanceAfter(), tx.getReason(), tx.getCreatedAt());
        }
    }
}
