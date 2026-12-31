package com.deployforge.project;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CustomDomainRepository extends JpaRepository<CustomDomain, UUID> {

    List<CustomDomain> findByProjectId(UUID projectId);

    Optional<CustomDomain> findByDomainName(String domainName);

    Optional<CustomDomain> findByVerificationToken(String verificationToken);

    /**
     * Find custom domains pending verification (likely to expire their verification token after some
     * time, so we should retry or fail them).
     */
    List<CustomDomain> findByStatusAndCreatedAtBefore(
            CustomDomain.DomainStatus status, LocalDateTime cutoff);

    List<CustomDomain> findByStatus(CustomDomain.DomainStatus status);
}
