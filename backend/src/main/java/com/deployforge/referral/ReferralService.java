package com.deployforge.referral;

import com.deployforge.config.DeployForgeProperties;
import com.deployforge.credit.CreditService;
import com.deployforge.credit.CreditTransactionReason;
import com.deployforge.user.User;
import com.deployforge.user.UserRepository;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records referrals and pays both sides - but only once the referred user is proven real.
 *
 * <p>Flow: at signup a referral is recorded {@code PENDING} with no credits moved. When the referee
 * ships their first deployment, {@link #rewardForFirstDeploy} pays both sides and the referral turns
 * {@code REWARDED}. This defeats the obvious abuse - creating throwaway accounts to farm bonuses -
 * because an abuser would have to actually deploy from each one.
 *
 * <p>Every invalid case (bad code, self-referral, already referred) is a silent no-op; signing up
 * and deploying must never fail because of the referral layer.
 */
@Service
public class ReferralService {

    private static final Logger log = LoggerFactory.getLogger(ReferralService.class);

    private final ReferralRepository referralRepository;
    private final UserRepository userRepository;
    private final CreditService creditService;
    private final DeployForgeProperties properties;

    public ReferralService(
            ReferralRepository referralRepository,
            UserRepository userRepository,
            CreditService creditService,
            DeployForgeProperties properties) {
        this.referralRepository = referralRepository;
        this.userRepository = userRepository;
        this.creditService = creditService;
        this.properties = properties;
    }

    /**
     * Records a pending referral at signup. No credits move yet - that waits for the referee's first
     * deployment. Must run inside the signup transaction, after the new user exists.
     */
    @Transactional
    public void recordPending(String code, UUID newUserId) {
        if (code == null || code.isBlank()) {
            return;
        }
        User referrer = userRepository.findByReferralCode(code.trim().toLowerCase()).orElse(null);
        if (referrer == null) {
            // Codes are stored case-insensitively; also try the raw value for older mixed-case codes.
            referrer = userRepository.findByReferralCode(code.trim()).orElse(null);
        }
        if (referrer == null) {
            log.info("referral_code_unknown code={}", code);
            return;
        }
        if (referrer.getId().equals(newUserId)) {
            return; // cannot refer yourself
        }
        if (referralRepository.existsByRefereeUserId(newUserId)) {
            return; // one referral per user, ever
        }
        referralRepository.save(new Referral(referrer.getId(), newUserId, code.trim()));
        log.info("referral_pending referrer={} referee={} code={}", referrer.getId(), newUserId, code);
    }

    /**
     * Called when a user completes a deployment. If they were referred and the referral is still
     * pending, both sides are paid now and the referral is marked rewarded. A no-op otherwise.
     */
    @Transactional
    public void rewardForFirstDeploy(UUID refereeUserId) {
        Referral referral = referralRepository.findByRefereeUserId(refereeUserId).orElse(null);
        if (referral == null || !referral.isPending()) {
            return;
        }
        long refereeBonus = properties.credits().referralBonusReferee();
        long referrerBonus = properties.credits().referralBonusReferrer();

        creditService.grant(
                refereeUserId,
                refereeBonus,
                CreditTransactionReason.REFERRAL_BONUS_REFEREE,
                Map.of("referrerUserId", referral.getReferrerUserId().toString()));
        creditService.grant(
                referral.getReferrerUserId(),
                referrerBonus,
                CreditTransactionReason.REFERRAL_BONUS_REFERRER,
                Map.of("refereeUserId", refereeUserId.toString()));

        referral.markRewarded(referrerBonus, refereeBonus);
        referralRepository.save(referral);
        log.info(
                "referral_rewarded referrer={} referee={}",
                referral.getReferrerUserId(),
                refereeUserId);

        maybeAwardMilestone(referral.getReferrerUserId());
    }

    /**
     * When a referrer crosses a milestone count of rewarded referrals, pay a one-off bonus. Each
     * milestone is granted at most once by keying the ledger entry on the milestone number.
     */
    private void maybeAwardMilestone(UUID referrerUserId) {
        long rewarded =
                referralRepository.countByReferrerUserIdAndStatus(referrerUserId, ReferralStatus.REWARDED);
        DeployForgeProperties.Credits credits = properties.credits();
        if (credits.referralMilestoneEvery() <= 0 || credits.referralMilestoneBonus() <= 0) {
            return;
        }
        if (rewarded % credits.referralMilestoneEvery() == 0) {
            long milestoneNumber = rewarded / credits.referralMilestoneEvery();
            creditService.grant(
                    referrerUserId,
                    credits.referralMilestoneBonus(),
                    CreditTransactionReason.REFERRAL_BONUS_REFERRER,
                    Map.of("milestone", String.valueOf(milestoneNumber)));
            log.info("referral_milestone_awarded referrer={} milestone={}", referrerUserId, milestoneNumber);
        }
    }

    @Transactional(readOnly = true)
    public long countReferrals(UUID referrerUserId) {
        return referralRepository.countByReferrerUserId(referrerUserId);
    }

    @Transactional(readOnly = true)
    public long countRewarded(UUID referrerUserId) {
        return referralRepository.countByReferrerUserIdAndStatus(referrerUserId, ReferralStatus.REWARDED);
    }

    @Transactional(readOnly = true)
    public java.util.List<Referral> history(UUID referrerUserId) {
        return referralRepository.findByReferrerUserIdOrderByCreatedAtDesc(referrerUserId);
    }
}
