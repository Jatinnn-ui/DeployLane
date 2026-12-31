package com.deployforge.user;

import com.deployforge.common.jpa.AuditedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/**
 * A platform user, always originating from a GitHub identity.
 *
 * <p>{@code githubUserId} is the immutable GitHub account id and the real identity key - usernames
 * can be renamed and must never be used for lookups.
 */
@Entity
@Table(name = "users")
public class User extends AuditedEntity {

    @Column(name = "name")
    private String name;

    @Column(name = "email")
    private String email;

    @Column(name = "avatar_url", length = 1024)
    private String avatarUrl;

    @Column(name = "github_user_id", unique = true)
    private Long githubUserId;

    @Column(name = "github_username")
    private String githubUsername;

    @Column(name = "referral_code", length = 16, unique = true)
    private String referralCode;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "plan", nullable = false, length = 32)
    private com.deployforge.subscription.Plan plan = com.deployforge.subscription.Plan.FREE;

    protected User() {}

    public User(Long githubUserId, String githubUsername, String name, String email, String avatarUrl) {
        this.githubUserId = githubUserId;
        this.githubUsername = githubUsername;
        this.name = name;
        this.email = email;
        this.avatarUrl = avatarUrl;
    }

    /**
     * Creates a user that has no GitHub identity yet - for example one who signed in with Google.
     * Such a user can still connect GitHub later and deploy from repositories.
     */
    public static User withoutGithub(String name, String email, String avatarUrl) {
        return new User(null, null, name, email, avatarUrl);
    }

    /**
     * Display name, falling back to the GitHub handle and then the email local part when the profile
     * has no name set. Never returns null so UI and tokens always have something to show.
     */
    public String displayName() {
        if (name != null && !name.isBlank()) {
            return name;
        }
        if (githubUsername != null && !githubUsername.isBlank()) {
            return githubUsername;
        }
        if (email != null && !email.isBlank()) {
            int at = email.indexOf('@');
            return at > 0 ? email.substring(0, at) : email;
        }
        return "user";
    }

    public void setGithubUserId(Long githubUserId) {
        this.githubUserId = githubUserId;
    }

    public String getReferralCode() {
        return referralCode;
    }

    public void setReferralCode(String referralCode) {
        this.referralCode = referralCode;
    }

    public com.deployforge.subscription.Plan getPlan() {
        return plan == null ? com.deployforge.subscription.Plan.FREE : plan;
    }

    public void setPlan(com.deployforge.subscription.Plan plan) {
        this.plan = plan;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getAvatarUrl() {
        return avatarUrl;
    }

    public void setAvatarUrl(String avatarUrl) {
        this.avatarUrl = avatarUrl;
    }

    public Long getGithubUserId() {
        return githubUserId;
    }

    public String getGithubUsername() {
        return githubUsername;
    }

    public void setGithubUsername(String githubUsername) {
        this.githubUsername = githubUsername;
    }
}
