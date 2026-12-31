package com.deployforge.project;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface DomainCertificateRepository extends JpaRepository<DomainCertificate, UUID> {

    /**
     * Find the most recent (latest created) certificate for a custom domain. Used when retrieving
     * the active certificate for Traefik labels.
     */
    @Query(
            value =
                    "SELECT * FROM domain_certificates WHERE custom_domain_id = :customDomainId ORDER BY created_at DESC LIMIT 1",
            nativeQuery = true)
    Optional<DomainCertificate> findLatestByCustomDomainId(@Param("customDomainId") UUID customDomainId);

    /** Find certificates expiring before a given deadline, for renewal scheduling. */
    List<DomainCertificate> findByExpiresAtBefore(LocalDateTime expiresAt);

    /** Find certificates that expire within a threshold (e.g., 30 days). */
    @Query(
            value =
                    "SELECT * FROM domain_certificates WHERE expires_at > :now AND expires_at <= :deadline ORDER BY expires_at ASC",
            nativeQuery = true)
    List<DomainCertificate> findExpiringSoon(
            @Param("now") LocalDateTime now, @Param("deadline") LocalDateTime deadline);

    void deleteByCustomDomainId(UUID customDomainId);
}
