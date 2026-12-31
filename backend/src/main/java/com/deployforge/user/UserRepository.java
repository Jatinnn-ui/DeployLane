package com.deployforge.user;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByGithubUserId(Long githubUserId);

    Optional<User> findByGithubUsernameIgnoreCase(String githubUsername);

    Optional<User> findByReferralCode(String referralCode);

    boolean existsByReferralCode(String referralCode);

    List<User> findByIdIn(List<UUID> ids);
}
