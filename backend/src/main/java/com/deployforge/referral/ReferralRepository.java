package com.deployforge.referral;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReferralRepository extends JpaRepository<Referral, UUID> {

    boolean existsByRefereeUserId(UUID refereeUserId);

    Optional<Referral> findByRefereeUserId(UUID refereeUserId);

    long countByReferrerUserId(UUID referrerUserId);

    long countByReferrerUserIdAndStatus(UUID referrerUserId, ReferralStatus status);

    List<Referral> findByReferrerUserIdOrderByCreatedAtDesc(UUID referrerUserId);
}
