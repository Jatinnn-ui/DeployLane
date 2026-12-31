package com.deployforge.credit;

import com.deployforge.common.error.Exceptions.InsufficientCreditsException;
import com.deployforge.config.DeployForgeProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The credit wallet's single writer.
 *
 * <p>Every mutation updates the balance and appends a ledger row in one transaction, so the running
 * total and the audit trail can never disagree. Concurrent spends are made safe by the account's
 * optimistic version: a losing writer retries against the fresh balance rather than overdrawing.
 */
@Service
public class CreditService {

    private static final Logger log = LoggerFactory.getLogger(CreditService.class);
    private static final int MAX_ATTEMPTS = 4;

    private final CreditAccountRepository accountRepository;
    private final CreditTransactionRepository transactionRepository;
    private final DeployForgeProperties properties;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;

    public CreditService(
            CreditAccountRepository accountRepository,
            CreditTransactionRepository transactionRepository,
            DeployForgeProperties properties,
            ObjectMapper objectMapper,
            PlatformTransactionManager transactionManager) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    @Transactional(readOnly = true)
    public long getBalance(UUID userId) {
        return accountRepository.findByUserId(userId).map(CreditAccount::getBalance).orElse(0L);
    }

    @Transactional(readOnly = true)
    public java.util.List<CreditTransaction> recentTransactions(UUID userId, int limit) {
        return transactionRepository.findByUserIdOrderByCreatedAtDesc(
                userId, org.springframework.data.domain.PageRequest.of(0, limit));
    }

    /** Adds credits to a user's wallet and records the reason. Returns the new balance. */
    public long grant(UUID userId, long amount, CreditTransactionReason reason, Map<String, ?> metadata) {
        if (amount <= 0) {
            return getBalance(userId);
        }
        return withRetry(() -> grantOnce(userId, amount, reason, metadata));
    }

    /**
     * Deducts credits from a user's wallet. Returns the new balance.
     *
     * @throws InsufficientCreditsException when the balance is below {@code amount}; nothing is written
     */
    public long spend(UUID userId, long amount, CreditTransactionReason reason, Map<String, ?> metadata) {
        if (amount <= 0) {
            return getBalance(userId);
        }
        return withRetry(() -> spendOnce(userId, amount, reason, metadata));
    }

    private long grantOnce(
            UUID userId, long amount, CreditTransactionReason reason, Map<String, ?> metadata) {
        CreditAccount account = requireAccount(userId);
        account.credit(amount);
        accountRepository.save(account);
        transactionRepository.save(
                new CreditTransaction(userId, amount, account.getBalance(), reason, serialize(metadata)));
        log.info(
                "credit_granted user={} amount={} reason={} balance={}",
                userId,
                amount,
                reason,
                account.getBalance());
        return account.getBalance();
    }

    private long spendOnce(
            UUID userId, long amount, CreditTransactionReason reason, Map<String, ?> metadata) {
        CreditAccount account = requireAccount(userId);
        if (account.getBalance() < amount) {
            throw new InsufficientCreditsException(
                    "Not enough credits. This costs "
                            + formatUsd(amount)
                            + " and your balance is "
                            + formatUsd(account.getBalance())
                            + ". Earn more with referrals, or upgrade once paid plans are available.");
        }
        account.debit(amount);
        accountRepository.save(account);
        transactionRepository.save(
                new CreditTransaction(userId, -amount, account.getBalance(), reason, serialize(metadata)));
        log.info(
                "credit_spent user={} amount={} reason={} balance={}",
                userId,
                amount,
                reason,
                account.getBalance());
        return account.getBalance();
    }

    /**
     * Retries the operation when two writers raced on the same account. The operation itself is
     * transactional, so each attempt reads a fresh balance; an {@link InsufficientCreditsException}
     * is a real answer and is never retried.
     */
    private long withRetry(Supplier<Long> operation) {
        ObjectOptimisticLockingFailureException last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                // Each attempt runs in its own transaction so it reads a fresh balance.
                return transactionTemplate.execute(status -> operation.get());
            } catch (ObjectOptimisticLockingFailureException e) {
                last = e;
                log.debug("credit_optimistic_retry attempt={}", attempt);
            }
        }
        throw last;
    }

    /** Lazily creates the wallet the first time a user is granted or charged credits. */
    private CreditAccount requireAccount(UUID userId) {
        return accountRepository
                .findByUserId(userId)
                .orElseGet(() -> accountRepository.save(new CreditAccount(userId)));
    }

    /** Credits are US cents; render them as dollars for human-facing messages. */
    private static String formatUsd(long credits) {
        return String.format("$%.2f", credits / 100.0);
    }

    private String serialize(Map<String, ?> metadata) {
        if (metadata == null || metadata.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(metadata);
        } catch (JsonProcessingException e) {
            // Metadata is for humans reading the ledger; never fail a credit operation over it.
            log.warn("credit_metadata_serialization_failed reason={}", e.getOriginalMessage());
            return null;
        }
    }
}
