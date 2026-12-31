package com.deployforge.credit;

/** Why a credit ledger entry was written. Stored as a string so the ledger stays human-readable. */
public enum CreditTransactionReason {
    /** Free credits granted when an account is first created. */
    SIGNUP_GRANT,
    /** Bonus to the person whose referral code was used. */
    REFERRAL_BONUS_REFERRER,
    /** Bonus to the newly referred user. */
    REFERRAL_BONUS_REFEREE,
    /** Credits consumed by a deployment. */
    DEPLOYMENT_SPEND,
    /** Credits returned when a charged action could not proceed. */
    REFUND,
    /** Manual correction by an operator. */
    ADMIN_ADJUSTMENT,
    /** Recurring allowance from a subscription plan. */
    PLAN_ALLOWANCE
}
