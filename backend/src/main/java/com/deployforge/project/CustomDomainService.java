package com.deployforge.project;

import com.deployforge.config.DeployForgeProperties;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Manages custom domain registration and verification. Users bring their own domain, verify
 * ownership via DNS TXT record, then the domain is provisioned for their deployments.
 */
@Service
public class CustomDomainService {

    private static final Logger log = LoggerFactory.getLogger(CustomDomainService.class);
    private static final int VERIFICATION_TOKEN_LENGTH = 32;
    private static final String VERIFICATION_RECORD_PREFIX = "_deployforge-verify-";

    private final CustomDomainRepository customDomainRepository;
    private final DeployForgeProperties properties;
    private final DomainProof proof;

    public CustomDomainService(CustomDomainRepository customDomainRepository, DeployForgeProperties properties, DomainProof proof) {
        this.customDomainRepository = customDomainRepository;
        this.properties = properties;
        this.proof = proof;
    }

    /**
     * Adds a custom domain to a project. The domain is stored in PENDING_VERIFICATION status; the
     * user must prove ownership by adding a TXT record.
     *
     * @throws CustomDomainException if domain is invalid, already added, or Traefik routing not
     *     enabled
     */
    @Transactional
    public CustomDomain addCustomDomain(UUID projectId, String rawDomainName) {

        // Clean up common copy-paste mistakes (http:// prefix, trailing slash, path, spaces,
        // uppercase) instead of rejecting them outright. This mirrors how Vercel/Netlify behave and
        // removes the most common cause of "failed to add domain".
        String domainName = normalizeDomain(rawDomainName);

        // Validate domain syntax after normalization.
        if (domainName == null || domainName.isBlank() || !isDomainNameValid(domainName)) {
            throw new CustomDomainException(
                    "That doesn't look like a valid domain. Enter a hostname like app.example.com.");
        }

        // Check if domain is already registered (by anyone)
        if (customDomainRepository.findByDomainName(domainName).isPresent()) {
            log.warn("custom_domain_add_rejected reason=already_in_use domain=[{}]", domainName);
            throw new CustomDomainException("That domain is already added: " + domainName);
        }

        // Custom domains only actually route when Traefik mode is active. In local port mode we
        // still let the domain be registered, verified and have a cert provisioned - the routing
        // labels simply won't take effect until the deployment runs under Traefik. This keeps the
        // feature testable locally instead of hard-failing.
        if (!properties.deployment().isTraefikRouting()) {
            log.warn(
                    "custom_domain_added_without_traefik projectId={} domain={} - routing will not be"
                            + " active until DEPLOYMENT_ROUTING_MODE=traefik",
                    projectId,
                    domainName);
        }

        // Generate verification token
        String verificationToken = generateVerificationToken();

        CustomDomain domain = new CustomDomain(projectId, domainName, verificationToken);
        customDomainRepository.save(domain);
        log.info("custom_domain_added projectId={} domain={} status={}", projectId, domainName, domain.getStatus());
        return domain;
    }

    /**
     * Verify ownership before allowing a pending hostname to change state.
     *
     * @throws CustomDomainException if domain not found or already verified
     */
    @Transactional
    public void verifyDomain(UUID projectId, UUID domainId) {
        CustomDomain domain =
                customDomainRepository
                        .findById(domainId)
                        .orElseThrow(() -> new CustomDomainException("Domain not found"));

        if (!domain.getProjectId().equals(projectId)) {
            throw new CustomDomainException("Project does not own this domain");
        }

        if (domain.getStatus() != CustomDomain.DomainStatus.PENDING_VERIFICATION) {
            throw new CustomDomainException(
                    "Domain status is " + domain.getStatus() + "; expected PENDING_VERIFICATION");
        }

        String token = domain.getVerificationToken();
        if (!proof.matches(buildVerificationRecordName(domain.getDomainName(), token),
                buildVerificationTxtValue(token))) {
            throw new CustomDomainException("TXT record not confirmed. Check the name and value, then retry after DNS propagation.");
        }
        domain.markVerified(LocalDateTime.now());
        customDomainRepository.save(domain);
        log.info("domain_verified domain={} projectId={}", domain.getDomainName(), projectId);
    }

    /** Lists all custom domains for a project. */
    public List<CustomDomain> listCustomDomains(UUID projectId) {
        return customDomainRepository.findByProjectId(projectId);
    }

    /** Revokes a custom domain (marks it REVOKED). */
    @Transactional
    public void revokeCustomDomain(UUID projectId, UUID domainId) {
        CustomDomain domain =
                customDomainRepository
                        .findById(domainId)
                        .orElseThrow(() -> new CustomDomainException("Domain not found"));

        if (!domain.getProjectId().equals(projectId)) {
            throw new CustomDomainException("Project does not own this domain");
        }

        domain.markRevoked();
        customDomainRepository.save(domain);
        log.info("domain_revoked domain={} projectId={}", domain.getDomainName(), projectId);
    }

    // ================================================================== Helpers

    private static String generateVerificationToken() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, VERIFICATION_TOKEN_LENGTH);
    }

    private static String extractRandomIdFromToken(String verificationToken) {
        return verificationToken.substring(0, Math.min(8, verificationToken.length()));
    }

    public static String buildVerificationTxtValue(String verificationToken) {
        return "deployforge-" + extractRandomIdFromToken(verificationToken) + "-" + verificationToken;
    }

    public static String buildVerificationRecordName(String domain, String verificationToken) {
        String randomId = extractRandomIdFromToken(verificationToken);
        return VERIFICATION_RECORD_PREFIX + randomId + "." + domain;
    }

    /**
     * Cleans common user input mistakes into a bare hostname: strips scheme (http/https), any path
     * or query, a leading "www.", surrounding whitespace, a trailing dot, and lowercases it.
     * Returns null if nothing usable remains.
     */
    static String normalizeDomain(String input) {
        if (input == null) {
            return null;
        }
        String value = input.trim().toLowerCase();
        if (value.isEmpty()) {
            return null;
        }
        // Drop scheme like http:// or https://
        int scheme = value.indexOf("://");
        if (scheme >= 0) {
            value = value.substring(scheme + 3);
        }
        // Drop anything from the first slash, question mark or colon (path, query, port)
        int cut = value.length();
        for (char c : new char[] {'/', '?', '#', ':'}) {
            int idx = value.indexOf(c);
            if (idx >= 0 && idx < cut) {
                cut = idx;
            }
        }
        value = value.substring(0, cut);
        // Strip a leading www.
        if (value.startsWith("www.")) {
            value = value.substring(4);
        }
        // Strip a trailing dot (fully-qualified form)
        while (value.endsWith(".")) {
            value = value.substring(0, value.length() - 1);
        }
        return value.isEmpty() ? null : value;
    }

    private static boolean isDomainNameValid(String domain) {
        // Simple validation: must match DNS name pattern (alphanumeric, hyphens, dots; no spaces, no
        // wildcards)
        return domain.length() <= 225 && domain.contains(".") && !domain.matches("[0-9.]+")
                && !domain.contains(".-") && !domain.contains("-.") && domain.matches("^(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(\\.[a-zA-Z0-9-]{1,63})*$");
    }

    /** Exception for domain-related errors. */
    public static class CustomDomainException extends RuntimeException {
        public CustomDomainException(String message) {
            super(message);
        }

        public CustomDomainException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
