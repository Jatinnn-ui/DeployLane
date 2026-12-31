package com.deployforge.subscription;

/**
 * A subscription tier.
 *
 * <p>Only {@link #FREE} is live today; paid tiers are defined but marked {@code comingSoon} so the
 * pricing page and the enforcement layer share one source of truth. Numeric limits (like the free
 * project cap) are read from configuration rather than baked in here, so they can be tuned without a
 * redeploy.
 */
public enum Plan {
    FREE("Free", false),
    PRO("Pro", true);

    private final String displayName;
    private final boolean comingSoon;

    Plan(String displayName, boolean comingSoon) {
        this.displayName = displayName;
        this.comingSoon = comingSoon;
    }

    public String displayName() {
        return displayName;
    }

    /** True for tiers that are advertised but cannot be selected yet (no payment flow). */
    public boolean comingSoon() {
        return comingSoon;
    }

    /** True for tiers a user can actually be on right now. */
    public boolean active() {
        return !comingSoon;
    }
}
