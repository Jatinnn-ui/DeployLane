package com.deployforge.project;

import com.deployforge.common.jpa.AuditedEntity;
import jakarta.persistence.*;

/** A custom domain registered to a project. Users can bring their own domain via DNS verification. */
@Entity
@Table(
        name = "custom_domains",
        uniqueConstraints = @UniqueConstraint(columnNames = "domain_name"),
        indexes = {@Index(name = "ix_custom_domain_project_status", columnList = "project_id,status")})
public class CustomDomain extends AuditedEntity {

    @Column(name = "project_id", nullable = false)
    private java.util.UUID projectId;

    @Column(name = "domain_name", nullable = false)
    private String domainName;

    /**
     * A random token used in the DNS verification record. The user adds a TXT record
     * {@code _deployforge-verify-<randomId>.domainName = "deployforge-<randomId>-<verificationToken>"}.
     * We check for a match to confirm ownership.
     */
    @Column(name = "verification_token")
    private String verificationToken;

    /**
     * When the domain was successfully verified (TXT record matched). Null until verified.
     */
    @Column(name = "verified_at")
    private java.time.LocalDateTime verifiedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private DomainStatus status;

    /** Status progression: PENDING_VERIFICATION → VERIFIED (user adds TXT record), FAILED (verification failed), REVOKED (user deleted). */
    public enum DomainStatus {
        PENDING_VERIFICATION,
        VERIFIED,
        FAILED,
        REVOKED
    }

    protected CustomDomain() {}

    public CustomDomain(java.util.UUID projectId, String domainName, String verificationToken) {
        this.projectId = projectId;
        this.domainName = domainName;
        this.verificationToken = verificationToken;
        this.status = DomainStatus.PENDING_VERIFICATION;
    }

    public java.util.UUID getProjectId() {
        return projectId;
    }

    public String getDomainName() {
        return domainName;
    }

    public String getVerificationToken() {
        return verificationToken;
    }

    public java.time.LocalDateTime getVerifiedAt() {
        return verifiedAt;
    }

    public DomainStatus getStatus() {
        return status;
    }

    public void markVerified(java.time.LocalDateTime verifiedAt) {
        this.verifiedAt = verifiedAt;
        this.status = DomainStatus.VERIFIED;
    }

    public void markFailed() {
        this.status = DomainStatus.FAILED;
    }

    public void markRevoked() {
        this.status = DomainStatus.REVOKED;
    }
}
