package com.deployforge.referral;

import com.deployforge.common.jpa.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A record that one user ({@code referrerUserId}) brought in another ({@code refereeUserId}).
 *
 * <p>The database enforces that each referee appears at most once, so a user can only ever be
 * referred - and rewarded - a single time. A referral is created {@code PENDING} at signup and
 * becomes {@code REWARDED} only once the referee ships their first deployment, which is the
 * anti-fraud gate.
 */
@Entity
@Table(name = "referrals")
public class Referral extends BaseEntity {

    @Column(name = "referrer_user_id", nullable = false)
    private UUID referrerUserId;

    @Column(name = "referee_user_id", nullable = false)
    private UUID refereeUserId;

    @Column(name = "code", nullable = false, length = 16)
    private String code;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private ReferralStatus status = ReferralStatus.PENDING;

    @Column(name = "rewarded_at")
    private Instant rewardedAt;

    @Column(name = "referrer_credits", nullable = false)
    private long referrerCredits;

    @Column(name = "referee_credits", nullable = false)
    private long refereeCredits;

    protected Referral() {}

    public Referral(UUID referrerUserId, UUID refereeUserId, String code) {
        this.referrerUserId = referrerUserId;
        this.refereeUserId = refereeUserId;
        this.code = code;
        this.status = ReferralStatus.PENDING;
    }

    public UUID getReferrerUserId() {
        return referrerUserId;
    }

    public UUID getRefereeUserId() {
        return refereeUserId;
    }

    public String getCode() {
        return code;
    }

    public ReferralStatus getStatus() {
        return status;
    }

    public Instant getRewardedAt() {
        return rewardedAt;
    }

    public long getReferrerCredits() {
        return referrerCredits;
    }

    public long getRefereeCredits() {
        return refereeCredits;
    }

    public boolean isPending() {
        return status == ReferralStatus.PENDING;
    }

    /** Marks this referral paid and records what each side received. */
    public void markRewarded(long referrerCredits, long refereeCredits) {
        this.status = ReferralStatus.REWARDED;
        this.rewardedAt = Instant.now();
        this.referrerCredits = referrerCredits;
        this.refereeCredits = refereeCredits;
    }
}
