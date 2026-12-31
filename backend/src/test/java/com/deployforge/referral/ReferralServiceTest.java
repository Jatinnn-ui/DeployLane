package com.deployforge.referral;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.deployforge.config.DeployForgeProperties;
import com.deployforge.credit.CreditService;
import com.deployforge.credit.CreditTransactionReason;
import com.deployforge.user.User;
import com.deployforge.user.UserRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

/** Unit tests for referral recording (pending) and the reward-on-first-deploy flow. */
class ReferralServiceTest {

    private ReferralRepository referralRepository;
    private UserRepository userRepository;
    private CreditService creditService;
    private ReferralService service;

    private final UUID newUserId = UUID.randomUUID();
    private final UUID referrerId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        referralRepository = Mockito.mock(ReferralRepository.class);
        userRepository = Mockito.mock(UserRepository.class);
        creditService = Mockito.mock(CreditService.class);

        DeployForgeProperties.Credits credits =
                new DeployForgeProperties.Credits(500, 125, 250, 250, 5, 500);
        DeployForgeProperties properties = Mockito.mock(DeployForgeProperties.class);
        when(properties.credits()).thenReturn(credits);

        service = new ReferralService(referralRepository, userRepository, creditService, properties);
    }

    private User referrerWithId(UUID id) {
        User u = User.withoutGithub("Referrer", "r@example.com", null);
        u.setId(id);
        return u;
    }

    // ---------------------------------------------------------------- recordPending

    @Test
    @DisplayName("recording a valid referral stores a pending row and pays nobody yet")
    void recordPendingNoCredits() {
        when(userRepository.findByReferralCode("abc123")).thenReturn(Optional.of(referrerWithId(referrerId)));
        when(referralRepository.existsByRefereeUserId(newUserId)).thenReturn(false);

        service.recordPending("abc123", newUserId);

        verify(referralRepository).save(any(Referral.class));
        verify(creditService, never()).grant(any(), anyLong(), any(), any());
    }

    @Test
    @DisplayName("an unknown code records nothing")
    void unknownCodeNoOp() {
        when(userRepository.findByReferralCode(any())).thenReturn(Optional.empty());

        service.recordPending("nope", newUserId);

        verify(referralRepository, never()).save(any());
    }

    @Test
    @DisplayName("you cannot refer yourself")
    void selfReferralNoOp() {
        when(userRepository.findByReferralCode("self")).thenReturn(Optional.of(referrerWithId(newUserId)));

        service.recordPending("self", newUserId);

        verify(referralRepository, never()).save(any());
    }

    @Test
    @DisplayName("an already-referred user is not recorded again")
    void alreadyReferredNoOp() {
        when(userRepository.findByReferralCode("abc123")).thenReturn(Optional.of(referrerWithId(referrerId)));
        when(referralRepository.existsByRefereeUserId(newUserId)).thenReturn(true);

        service.recordPending("abc123", newUserId);

        verify(referralRepository, never()).save(any());
    }

    @Test
    @DisplayName("a null or blank code records nothing")
    void blankCodeNoOp() {
        service.recordPending(null, newUserId);
        service.recordPending("  ", newUserId);

        verify(referralRepository, never()).save(any());
    }

    // ---------------------------------------------------------------- rewardForFirstDeploy

    @Test
    @DisplayName("first deploy pays both sides and marks the referral rewarded")
    void firstDeployRewardsBoth() {
        Referral pending = new Referral(referrerId, newUserId, "abc123");
        when(referralRepository.findByRefereeUserId(newUserId)).thenReturn(Optional.of(pending));
        when(referralRepository.countByReferrerUserIdAndStatus(eq(referrerId), eq(ReferralStatus.REWARDED)))
                .thenReturn(1L);

        service.rewardForFirstDeploy(newUserId);

        verify(creditService)
                .grant(eq(newUserId), eq(250L), eq(CreditTransactionReason.REFERRAL_BONUS_REFEREE), any());
        verify(creditService)
                .grant(eq(referrerId), eq(250L), eq(CreditTransactionReason.REFERRAL_BONUS_REFERRER), any());
        assertThat(pending.getStatus()).isEqualTo(ReferralStatus.REWARDED);
    }

    @Test
    @DisplayName("a deploy by a non-referred user does nothing")
    void deployWithoutReferralNoOp() {
        when(referralRepository.findByRefereeUserId(newUserId)).thenReturn(Optional.empty());

        service.rewardForFirstDeploy(newUserId);

        verify(creditService, never()).grant(any(), anyLong(), any(), any());
    }

    @Test
    @DisplayName("a referral already rewarded is not paid twice")
    void alreadyRewardedNoOp() {
        Referral rewarded = new Referral(referrerId, newUserId, "abc123");
        rewarded.markRewarded(250, 250);
        when(referralRepository.findByRefereeUserId(newUserId)).thenReturn(Optional.of(rewarded));

        service.rewardForFirstDeploy(newUserId);

        verify(creditService, never()).grant(any(), anyLong(), any(), any());
    }

    @Test
    @DisplayName("hitting the milestone count grants the milestone bonus too")
    void milestoneBonusAwarded() {
        Referral pending = new Referral(referrerId, newUserId, "abc123");
        when(referralRepository.findByRefereeUserId(newUserId)).thenReturn(Optional.of(pending));
        // 5 rewarded (every=5) -> milestone hit
        when(referralRepository.countByReferrerUserIdAndStatus(eq(referrerId), eq(ReferralStatus.REWARDED)))
                .thenReturn(5L);

        service.rewardForFirstDeploy(newUserId);

        // Milestone bonus (500) is granted to the referrer in addition to the normal referral bonus.
        verify(creditService)
                .grant(eq(referrerId), eq(500L), eq(CreditTransactionReason.REFERRAL_BONUS_REFERRER), any());
    }
}
