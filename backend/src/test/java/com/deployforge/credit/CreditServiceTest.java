package com.deployforge.credit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.deployforge.common.error.Exceptions.InsufficientCreditsException;
import com.deployforge.config.DeployForgeProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.invocation.InvocationOnMock;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionCallback;

/**
 * Unit tests for the credit wallet's writer. The transaction manager is a stub that simply runs the
 * callback, so these exercise the real balance and ledger logic without a database.
 */
class CreditServiceTest {

    private CreditAccountRepository accountRepository;
    private CreditTransactionRepository transactionRepository;
    private CreditService service;
    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        accountRepository = org.mockito.Mockito.mock(CreditAccountRepository.class);
        transactionRepository = org.mockito.Mockito.mock(CreditTransactionRepository.class);

        DeployForgeProperties.Credits credits = new DeployForgeProperties.Credits(500, 125, 250, 250, 5, 500);
        DeployForgeProperties properties = org.mockito.Mockito.mock(DeployForgeProperties.class);
        when(properties.credits()).thenReturn(credits);

        // A transaction manager whose template just executes the callback inline.
        PlatformTransactionManager txManager =
                org.mockito.Mockito.mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any())).thenReturn(null);

        // Saving an account returns the same instance (as JPA would).
        when(accountRepository.save(any(CreditAccount.class)))
                .thenAnswer((InvocationOnMock inv) -> inv.getArgument(0));
        when(transactionRepository.save(any(CreditTransaction.class)))
                .thenAnswer((InvocationOnMock inv) -> inv.getArgument(0));

        service = new CreditService(accountRepository, transactionRepository, properties, new ObjectMapper(), txManager);
    }

    @Test
    @DisplayName("granting credits increases the balance and writes a ledger row")
    void grantIncreasesBalanceAndLogs() {
        when(accountRepository.findByUserId(userId)).thenReturn(Optional.of(new CreditAccount(userId)));

        long balance = service.grant(userId, 500, CreditTransactionReason.SIGNUP_GRANT, Map.of("provider", "google"));

        assertThat(balance).isEqualTo(500);
        ArgumentCaptor<CreditTransaction> tx = ArgumentCaptor.forClass(CreditTransaction.class);
        verify(transactionRepository).save(tx.capture());
        assertThat(tx.getValue().getDelta()).isEqualTo(500);
        assertThat(tx.getValue().getBalanceAfter()).isEqualTo(500);
        assertThat(tx.getValue().getReason()).isEqualTo(CreditTransactionReason.SIGNUP_GRANT);
    }

    @Test
    @DisplayName("spending within balance decreases it and records a negative delta")
    void spendDecreasesBalance() {
        CreditAccount account = new CreditAccount(userId);
        service_grantDirect(account, 500);
        when(accountRepository.findByUserId(userId)).thenReturn(Optional.of(account));

        long balance = service.spend(userId, 125, CreditTransactionReason.DEPLOYMENT_SPEND, Map.of());

        assertThat(balance).isEqualTo(375);
        ArgumentCaptor<CreditTransaction> tx = ArgumentCaptor.forClass(CreditTransaction.class);
        verify(transactionRepository).save(tx.capture());
        assertThat(tx.getValue().getDelta()).isEqualTo(-125);
        assertThat(tx.getValue().getBalanceAfter()).isEqualTo(375);
    }

    @Test
    @DisplayName("spending more than the balance throws and writes nothing")
    void spendBeyondBalanceThrows() {
        CreditAccount account = new CreditAccount(userId);
        service_grantDirect(account, 100);
        when(accountRepository.findByUserId(userId)).thenReturn(Optional.of(account));

        assertThatThrownBy(
                        () ->
                                service.spend(
                                        userId, 125, CreditTransactionReason.DEPLOYMENT_SPEND, Map.of()))
                .isInstanceOf(InsufficientCreditsException.class);

        assertThat(account.getBalance()).isEqualTo(100);
        verify(transactionRepository, never()).save(any());
    }

    @Test
    @DisplayName("a zero or negative amount is a no-op that returns the current balance")
    void nonPositiveAmountIsNoOp() {
        CreditAccount account = new CreditAccount(userId);
        service_grantDirect(account, 42);
        when(accountRepository.findByUserId(userId)).thenReturn(Optional.of(account));

        assertThat(service.grant(userId, 0, CreditTransactionReason.ADMIN_ADJUSTMENT, Map.of())).isEqualTo(42);
        verify(transactionRepository, never()).save(any());
    }

    /** Helper to seed a balance without going through the mocked transaction path. */
    private void service_grantDirect(CreditAccount account, long amount) {
        account.credit(amount);
    }
}
