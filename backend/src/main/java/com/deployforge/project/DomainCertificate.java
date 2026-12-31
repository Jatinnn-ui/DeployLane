package com.deployforge.project;

import com.deployforge.common.jpa.AuditedEntity;
import jakarta.persistence.*;

/**
 * A wildcard TLS certificate for a custom domain. Supports both self-signed (MVP) and Let's Encrypt
 * (future). Stores the certificate and private key in PEM format.
 */
@Entity
@Table(
        name = "domain_certificates",
        indexes = {
            @Index(name = "ix_domain_certificate_expires", columnList = "expires_at"),
            @Index(name = "ix_domain_certificate_custom_domain", columnList = "custom_domain_id")
        })
public class DomainCertificate extends AuditedEntity {

    @Column(name = "custom_domain_id", nullable = false)
    private java.util.UUID customDomainId;

    @Column(name = "cert_pem", nullable = false, columnDefinition = "TEXT")
    private String certPem;

    @Column(name = "key_pem", nullable = false, columnDefinition = "TEXT")
    private String keyPem;

    @Column(name = "issued_at")
    private java.time.LocalDateTime issuedAt;

    @Column(name = "expires_at", nullable = false)
    private java.time.LocalDateTime expiresAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "provider", nullable = false)
    private CertificateProvider provider;

    /** Provider: SELF_SIGNED for MVP, LETSENCRYPT for production. */
    public enum CertificateProvider {
        SELF_SIGNED,
        LETSENCRYPT
    }

    protected DomainCertificate() {}

    public DomainCertificate(
            java.util.UUID customDomainId,
            String certPem,
            String keyPem,
            java.time.LocalDateTime issuedAt,
            java.time.LocalDateTime expiresAt,
            CertificateProvider provider) {
        this.customDomainId = customDomainId;
        this.certPem = certPem;
        this.keyPem = keyPem;
        this.issuedAt = issuedAt;
        this.expiresAt = expiresAt;
        this.provider = provider;
    }

    public java.util.UUID getCustomDomainId() {
        return customDomainId;
    }

    public String getCertPem() {
        return certPem;
    }

    public String getKeyPem() {
        return keyPem;
    }

    public java.time.LocalDateTime getIssuedAt() {
        return issuedAt;
    }

    public java.time.LocalDateTime getExpiresAt() {
        return expiresAt;
    }

    public CertificateProvider getProvider() {
        return provider;
    }

    public boolean isExpired(java.time.LocalDateTime now) {
        return now.isAfter(expiresAt);
    }

    public boolean expiresSoon(java.time.LocalDateTime now, java.time.Duration threshold) {
        java.time.LocalDateTime renewalDeadline = expiresAt.minus(threshold);
        return now.isAfter(renewalDeadline);
    }
}
