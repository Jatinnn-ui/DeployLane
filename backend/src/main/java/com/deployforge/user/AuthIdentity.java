package com.deployforge.user;

import com.deployforge.common.jpa.AuditedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;

/**
 * One external identity (GitHub, Google, ...) linked to a single platform {@link User}.
 *
 * <p>The pair {@code (provider, providerUserId)} is the immutable identity key the provider
 * guarantees. Emails and usernames can be changed by the user and must never be used for lookups.
 */
@Entity
@Table(name = "auth_identities")
public class AuthIdentity extends AuditedEntity {

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "provider", nullable = false, length = 32)
    private AuthProvider provider;

    @Column(name = "provider_user_id", nullable = false)
    private String providerUserId;

    @Column(name = "email", length = 320)
    private String email;

    protected AuthIdentity() {}

    public AuthIdentity(UUID userId, AuthProvider provider, String providerUserId, String email) {
        this.userId = userId;
        this.provider = provider;
        this.providerUserId = providerUserId;
        this.email = email;
    }

    public UUID getUserId() {
        return userId;
    }

    public AuthProvider getProvider() {
        return provider;
    }

    public String getProviderUserId() {
        return providerUserId;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }
}
