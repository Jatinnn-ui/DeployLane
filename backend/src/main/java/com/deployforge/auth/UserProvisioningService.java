package com.deployforge.auth;

import com.deployforge.credit.CreditService;
import com.deployforge.credit.CreditTransactionReason;
import com.deployforge.referral.ReferralCodeService;
import com.deployforge.referral.ReferralService;
import com.deployforge.github.GitHubService;
import com.deployforge.github.api.GitHubApiModels.GitHubAccessTokenResponse;
import com.deployforge.github.api.GitHubApiModels.GitHubUser;
import com.deployforge.user.AuthIdentity;
import com.deployforge.user.AuthIdentityRepository;
import com.deployforge.user.AuthProvider;
import com.deployforge.user.User;
import com.deployforge.user.UserRepository;
import com.deployforge.workspace.WorkspaceService;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Persists everything a successful GitHub login implies, in one transaction: the user identity, the
 * encrypted OAuth grant and the personal workspace.
 *
 * <p>Kept as its own bean on purpose - a {@code @Transactional} method called from inside the same
 * class would bypass the proxy and silently run without a transaction.
 */
@Service
public class UserProvisioningService {

    private final UserRepository userRepository;
    private final AuthIdentityRepository authIdentityRepository;
    private final GitHubService githubService;
    private final WorkspaceService workspaceService;
    private final CreditService creditService;
    private final ReferralCodeService referralCodeService;
    private final ReferralService referralService;
    private final com.deployforge.config.DeployForgeProperties properties;

    public UserProvisioningService(
            UserRepository userRepository,
            AuthIdentityRepository authIdentityRepository,
            GitHubService githubService,
            WorkspaceService workspaceService,
            CreditService creditService,
            ReferralCodeService referralCodeService,
            ReferralService referralService,
            com.deployforge.config.DeployForgeProperties properties) {
        this.userRepository = userRepository;
        this.authIdentityRepository = authIdentityRepository;
        this.githubService = githubService;
        this.workspaceService = workspaceService;
        this.creditService = creditService;
        this.referralCodeService = referralCodeService;
        this.referralService = referralService;
        this.properties = properties;
    }

    @Transactional
    public User provision(GitHubUser profile, String email, GitHubAccessTokenResponse tokenResponse) {
        return provision(profile, email, tokenResponse, null);
    }

    @Transactional
    public User provision(
            GitHubUser profile,
            String email,
            GitHubAccessTokenResponse tokenResponse,
            String referralCode) {
        User user =
                userRepository
                        .findByGithubUserId(profile.id())
                        .map(
                                existing -> {
                                    // GitHub handles can be renamed; the immutable account id is the identity.
                                    existing.setGithubUsername(profile.login());
                                    existing.setName(profile.name());
                                    existing.setAvatarUrl(profile.avatarUrl());
                                    if (email != null) {
                                        existing.setEmail(email);
                                    }
                                    return existing;
                                })
                        .orElseGet(
                                () ->
                                        new User(
                                                profile.id(),
                                                profile.login(),
                                                profile.name(),
                                                email,
                                                profile.avatarUrl()));
        boolean newAccount = user.getId() == null;
        if (newAccount) {
            user.setReferralCode(referralCodeService.generateUnique());
        }
        user = userRepository.save(user);

        linkIdentity(user.getId(), AuthProvider.GITHUB, String.valueOf(profile.id()), email);

        if (newAccount) {
            grantSignupCredits(user.getId(), "github");
            referralService.recordPending(referralCode, user.getId());
        }

        githubService.saveConnection(
                user.getId(),
                profile.id(),
                tokenResponse.accessToken(),
                tokenResponse.tokenType(),
                tokenResponse.scope());

        workspaceService.provisionPersonalWorkspace(user);
        githubService.evictCatalogue(user.getId());
        return user;
    }

    /**
     * Attaches a GitHub identity and token to an existing, already-authenticated user - the "connect
     * GitHub" flow for someone who first signed in with Google. No new user and no signup credits.
     *
     * @throws com.deployforge.common.error.Exceptions.ConflictException if this GitHub account is
     *     already linked to a different platform user
     */
    @Transactional
    public void linkGithub(
            java.util.UUID userId,
            GitHubUser profile,
            String email,
            GitHubAccessTokenResponse tokenResponse) {
        // If this GitHub account is already attached to a DIFFERENT platform user, move it here.
        // A GitHub account proves ownership, so whoever just authorised it is its rightful owner;
        // the previous account simply loses the connection (its repos/deployments are untouched).
        userRepository
                .findByGithubUserId(profile.id())
                .filter(existing -> !existing.getId().equals(userId))
                .ifPresent(previous -> detachGithubFrom(previous));

        User user = userRepository.findById(userId).orElseThrow();
        user.setGithubUserId(profile.id());
        user.setGithubUsername(profile.login());
        if (user.getName() == null || user.getName().isBlank()) {
            user.setName(profile.name());
        }
        if (user.getAvatarUrl() == null || user.getAvatarUrl().isBlank()) {
            user.setAvatarUrl(profile.avatarUrl());
        }
        userRepository.save(user);

        linkIdentity(userId, AuthProvider.GITHUB, String.valueOf(profile.id()), email);
        githubService.saveConnection(
                userId,
                profile.id(),
                tokenResponse.accessToken(),
                tokenResponse.tokenType(),
                tokenResponse.scope());
        githubService.evictCatalogue(userId);
    }

    /**
     * Removes the GitHub link from a user who previously held it, so the same GitHub account can be
     * moved to a different platform user. The user's workspaces, projects and deployments are not
     * touched - only their ability to clone from GitHub until they reconnect.
     */
    private void detachGithubFrom(User previous) {
        Long githubUserId = previous.getGithubUserId();
        previous.setGithubUserId(null);
        previous.setGithubUsername(null);
        userRepository.saveAndFlush(previous);
        githubService.disconnect(previous.getId());
        if (githubUserId != null) {
            authIdentityRepository.deleteByProviderAndProviderUserId(
                    AuthProvider.GITHUB, String.valueOf(githubUserId));
        }
    }

    /**
     * Finds or creates a user from a Google identity. Unlike GitHub provisioning this grants no
     * GitHub connection - a Google-only user can browse and deploy via file upload, and may connect
     * GitHub later to deploy from repositories.
     */
    @Transactional
    public User provisionGoogle(String googleSub, String email, String name, String avatarUrl) {
        return provisionGoogle(googleSub, email, name, avatarUrl, null);
    }

    @Transactional
    public User provisionGoogle(
            String googleSub, String email, String name, String avatarUrl, String referralCode) {
        return authIdentityRepository
                .findByProviderAndProviderUserId(AuthProvider.GOOGLE, googleSub)
                .map(
                        identity -> {
                            User existing =
                                    userRepository.findById(identity.getUserId()).orElseThrow();
                            if (name != null && !name.isBlank()) {
                                existing.setName(name);
                            }
                            if (avatarUrl != null && !avatarUrl.isBlank()) {
                                existing.setAvatarUrl(avatarUrl);
                            }
                            if (email != null) {
                                existing.setEmail(email);
                            }
                            return userRepository.save(existing);
                        })
                .orElseGet(() -> createGoogleUser(googleSub, email, name, avatarUrl, referralCode));
    }

    private User createGoogleUser(
            String googleSub, String email, String name, String avatarUrl, String referralCode) {
        User user = User.withoutGithub(name, email, avatarUrl);
        user.setReferralCode(referralCodeService.generateUnique());
        user = userRepository.save(user);
        linkIdentity(user.getId(), AuthProvider.GOOGLE, googleSub, email);
        workspaceService.provisionPersonalWorkspace(user);
        grantSignupCredits(user.getId(), "google");
        referralService.recordPending(referralCode, user.getId());
        return user;
    }

    /** Gives a brand-new account its free starting credits. */
    private void grantSignupCredits(java.util.UUID userId, String provider) {
        creditService.grant(
                userId,
                properties.credits().signupGrant(),
                CreditTransactionReason.SIGNUP_GRANT,
                Map.of("provider", provider));
    }

    /** Records the external identity once; subsequent logins just refresh the stored email. */
    private void linkIdentity(
            java.util.UUID userId, AuthProvider provider, String providerUserId, String email) {
        authIdentityRepository
                .findByProviderAndProviderUserId(provider, providerUserId)
                .ifPresentOrElse(
                        existing -> {
                            if (email != null) {
                                existing.setEmail(email);
                            }
                        },
                        () ->
                                authIdentityRepository.save(
                                        new AuthIdentity(userId, provider, providerUserId, email)));
    }
}
