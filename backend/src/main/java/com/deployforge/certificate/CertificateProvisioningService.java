package com.deployforge.certificate;

import com.deployforge.project.CustomDomain;
import com.deployforge.project.CustomDomainRepository;
import com.deployforge.project.DomainCertificate;
import com.deployforge.project.DomainCertificateRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provisions TLS certificates for verified custom domains. For MVP, generates self-signed
 * certificates; production can integrate Let's Encrypt.
 */
@Service
public class CertificateProvisioningService {

    private static final Logger log = LoggerFactory.getLogger(CertificateProvisioningService.class);

    private final CustomDomainRepository customDomainRepository;
    private final DomainCertificateRepository domainCertificateRepository;

    public CertificateProvisioningService(
            CustomDomainRepository customDomainRepository,
            DomainCertificateRepository domainCertificateRepository) {
        this.customDomainRepository = customDomainRepository;
        this.domainCertificateRepository = domainCertificateRepository;
    }

    /**
     * Provisions certificates for all verified custom domains that don't have an active certificate.
     * This method is called by a scheduled job.
     */
    @Transactional
    public void provisionCertificatesForVerifiedDomains() {
        // Find all verified domains
        List<CustomDomain> verifiedDomains =
                customDomainRepository.findByStatus(CustomDomain.DomainStatus.VERIFIED);

        for (CustomDomain domain : verifiedDomains) {
            // Check if an active certificate already exists
            var latestCert = domainCertificateRepository.findLatestByCustomDomainId(domain.getId());
            if (latestCert.isPresent() && !latestCert.get().isExpired(LocalDateTime.now())) {
                // Certificate is still valid, skip
                continue;
            }

            // Generate a new certificate
            try {
                provisionCertificateForDomain(domain);
            } catch (Exception e) {
                log.error(
                        "certificate_provisioning_failed domain={} error={}",
                        domain.getDomainName(),
                        e.getMessage(),
                        e);
                // Continue with the next domain; don't fail the entire job
            }
        }
    }

    /** Provisions a certificate for a single domain (called by the scheduled job or on-demand). */
    @Transactional
    public void provisionCertificateForDomain(CustomDomain domain) {
        log.info("certificate_provisioning_started domain={}", domain.getDomainName());

        // Generate self-signed certificate
        SelfSignedCertificateGenerator.CertificateKeyPair certKeyPair =
                SelfSignedCertificateGenerator.generateWildcardCertificate(domain.getDomainName());

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime expiresAt = now.plusDays(365); // Self-signed certs valid for 1 year

        DomainCertificate cert =
                new DomainCertificate(
                        domain.getId(),
                        certKeyPair.certificatePem(),
                        certKeyPair.privateKeyPem(),
                        now,
                        expiresAt,
                        DomainCertificate.CertificateProvider.SELF_SIGNED);

        domainCertificateRepository.save(cert);
        log.info(
                "certificate_provisioned domain={} expiresAt={} provider={}",
                domain.getDomainName(),
                expiresAt,
                cert.getProvider());
    }
}
