package com.deployforge.referral.dto;

/** Referral API payloads. */
public final class ReferralDtos {

    private ReferralDtos() {}

    /**
     * A user's referral code, a ready-to-share link, how many people they have referred, and the
     * total credits those referrals have earned them.
     */
    public record ReferralSummaryResponse(
            String code,
            String link,
            long referrals,
            long rewarded,
            long pending,
            long creditsEarned,
            int milestoneEvery,
            long milestoneBonus,
            long milestoneProgress,
            long nextMilestoneAt,
            java.util.List<ReferralEntry> history) {}

    /** One person this user referred, for the history list. */
    public record ReferralEntry(String name, String avatarUrl, String status, java.time.Instant joinedAt) {}

    public record UpdateReferralCodeRequest(String code) {}
}
