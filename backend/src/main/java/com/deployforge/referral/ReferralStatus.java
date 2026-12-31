package com.deployforge.referral;

/** Lifecycle of a referral. */
public enum ReferralStatus {
    /** Recorded at signup, not yet paid - waiting for the referee to prove themselves. */
    PENDING,
    /** Both sides have been credited. */
    REWARDED
}
