package com.deployforge.workspace;

import com.deployforge.activity.ActivityAction;
import com.deployforge.activity.ActivityService;
import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.common.error.Exceptions.ConflictException;
import com.deployforge.common.error.Exceptions.NotFoundException;
import com.deployforge.config.DeployForgeProperties;
import com.deployforge.subscription.ProjectQuotaGuard;
import com.deployforge.user.User;
import com.deployforge.user.UserRepository;
import com.deployforge.workspace.dto.WorkspaceDtos.CreateInvitationRequest;
import com.deployforge.workspace.dto.WorkspaceDtos.InvitationPreview;
import com.deployforge.workspace.dto.WorkspaceDtos.InvitationResponse;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * Workspace invitations: create a shareable invite link, list and revoke pending invites, and accept
 * an invite after signing in. There is no email delivery, so the token-carrying link is the whole
 * mechanism - the inviter shares it however they like.
 */
@Service
@Transactional(readOnly = true)
public class WorkspaceInvitationService {

    private static final Logger log = LoggerFactory.getLogger(WorkspaceInvitationService.class);
    private static final Duration INVITE_TTL = Duration.ofDays(7);
    private static final int MAX_PENDING_INVITES = 50;

    private final WorkspaceInvitationRepository invitationRepository;
    private final WorkspaceMemberRepository memberRepository;
    private final WorkspaceRepository workspaceRepository;
    private final UserRepository userRepository;
    private final AuthorizationService authorization;
    private final ProjectQuotaGuard quotaGuard;
    private final ActivityService activityService;
    private final DeployForgeProperties properties;
    private final SecureRandom random = new SecureRandom();

    public WorkspaceInvitationService(
            WorkspaceInvitationRepository invitationRepository,
            WorkspaceMemberRepository memberRepository,
            WorkspaceRepository workspaceRepository,
            UserRepository userRepository,
            AuthorizationService authorization,
            ProjectQuotaGuard quotaGuard,
            ActivityService activityService,
            DeployForgeProperties properties) {
        this.invitationRepository = invitationRepository;
        this.memberRepository = memberRepository;
        this.workspaceRepository = workspaceRepository;
        this.userRepository = userRepository;
        this.authorization = authorization;
        this.quotaGuard = quotaGuard;
        this.activityService = activityService;
        this.properties = properties;
    }

    // ============================================================ Create

    @Transactional
    public InvitationResponse create(UUID workspaceId, UUID actorId, CreateInvitationRequest request) {
        WorkspaceRole actorRole = authorization.require(workspaceId, actorId, Permission.MANAGE_MEMBERS);

        WorkspaceRole role = request.role();
        if (role == null || role == WorkspaceRole.OWNER) {
            throw new BadRequestException(
                    "Invitations can grant ADMIN, DEVELOPER or VIEWER - not OWNER.");
        }
        // No privilege escalation: you cannot invite someone at or above your own rank (owner aside).
        if (role.rank() >= actorRole.rank() && actorRole != WorkspaceRole.OWNER) {
            throw new BadRequestException("You cannot invite someone at a role equal to or above your own.");
        }

        String email = trimToNull(request.email());
        String githubUsername = trimToNull(request.githubUsername());

        // If the handle already resolves to a current member, there's nothing to invite.
        if (githubUsername != null) {
            userRepository
                    .findByGithubUsernameIgnoreCase(githubUsername)
                    .filter(u -> memberRepository.existsByWorkspaceIdAndUserId(workspaceId, u.getId()))
                    .ifPresent(
                            u -> {
                                throw new ConflictException(
                                        "@" + u.getGithubUsername() + " is already a member of this workspace.");
                            });
        }

        if (invitationRepository
                        .findByWorkspaceIdAndStatusOrderByCreatedAtDesc(workspaceId, InvitationStatus.PENDING)
                        .size()
                >= MAX_PENDING_INVITES) {
            throw new BadRequestException(
                    "This workspace already has the maximum of "
                            + MAX_PENDING_INVITES
                            + " pending invitations. Revoke some first.");
        }

        WorkspaceInvitation invitation =
                new WorkspaceInvitation(
                        workspaceId,
                        email,
                        githubUsername,
                        role,
                        generateToken(),
                        actorId,
                        Instant.now().plus(INVITE_TTL));
        invitationRepository.save(invitation);

        activityService.record(
                workspaceId,
                null,
                actorId,
                actorName(actorId),
                ActivityAction.MEMBER_INVITED,
                "INVITATION",
                invitation.getId().toString(),
                Map.of("role", role.name()));
        log.info(
                "workspace_invitation_created workspace={} invitation={} role={} by={}",
                workspaceId,
                invitation.getId(),
                role,
                actorId);
        return toResponse(invitation);
    }

    // ============================================================ List / revoke

    public List<InvitationResponse> listPending(UUID workspaceId, UUID actorId) {
        authorization.require(workspaceId, actorId, Permission.MANAGE_MEMBERS);
        return invitationRepository
                .findByWorkspaceIdAndStatusOrderByCreatedAtDesc(workspaceId, InvitationStatus.PENDING)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public void revoke(UUID workspaceId, UUID actorId, UUID invitationId) {
        authorization.require(workspaceId, actorId, Permission.MANAGE_MEMBERS);
        WorkspaceInvitation invitation =
                invitationRepository
                        .findById(invitationId)
                        .filter(i -> i.getWorkspaceId().equals(workspaceId))
                        .orElseThrow(() -> NotFoundException.of("Invitation", invitationId));
        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new BadRequestException("Only a pending invitation can be revoked.");
        }
        invitation.markRevoked();
        activityService.record(
                workspaceId,
                null,
                actorId,
                actorName(actorId),
                ActivityAction.INVITATION_REVOKED,
                "INVITATION",
                invitation.getId().toString(),
                Map.of());
        log.info("workspace_invitation_revoked workspace={} invitation={} by={}", workspaceId, invitationId, actorId);
    }

    // ============================================================ Preview / accept (by token)

    /** What an invitee sees before accepting. Readable by any authenticated user holding the token. */
    public InvitationPreview preview(String token, UUID viewerUserId) {
        WorkspaceInvitation invitation =
                invitationRepository
                        .findByToken(token)
                        .orElseThrow(() -> NotFoundException.of("Invitation", token));
        Workspace workspace = workspaceRepository.findById(invitation.getWorkspaceId()).orElse(null);
        String status =
                invitation.getStatus() == InvitationStatus.PENDING && invitation.isExpired()
                        ? "EXPIRED"
                        : invitation.getStatus().name();
        boolean alreadyMember =
                viewerUserId != null
                        && memberRepository.existsByWorkspaceIdAndUserId(
                                invitation.getWorkspaceId(), viewerUserId);
        return new InvitationPreview(
                workspace == null ? "This workspace" : workspace.getName(),
                invitation.getRole(),
                status,
                invitation.isAcceptable() && !alreadyMember,
                alreadyMember);
    }

    /**
     * Accepts an invitation for the signed-in user, creating their membership. Single-use: the invite
     * flips to ACCEPTED. Quota is checked here, because the seat is only consumed on join.
     */
    @Transactional
    public void accept(String token, UUID userId) {
        WorkspaceInvitation invitation =
                invitationRepository
                        .findByToken(token)
                        .orElseThrow(() -> NotFoundException.of("Invitation", token));

        if (invitation.getStatus() == InvitationStatus.REVOKED) {
            throw new BadRequestException("This invitation was revoked.");
        }
        if (invitation.getStatus() == InvitationStatus.ACCEPTED) {
            throw new BadRequestException("This invitation has already been used.");
        }
        if (invitation.isExpired()) {
            throw new BadRequestException("This invitation has expired. Ask for a new one.");
        }

        UUID workspaceId = invitation.getWorkspaceId();
        if (workspaceRepository.findById(workspaceId).isEmpty()) {
            throw new BadRequestException("The workspace for this invitation no longer exists.");
        }
        if (memberRepository.existsByWorkspaceIdAndUserId(workspaceId, userId)) {
            // Do NOT consume the invite: it may be meant for someone else, and the current user is
            // already in. Tell them clearly instead of silently "succeeding".
            throw new BadRequestException("You're already a member of this workspace.");
        }

        quotaGuard.requireCanAddMember(workspaceId);
        memberRepository.save(new WorkspaceMember(workspaceId, userId, invitation.getRole()));
        invitation.markAccepted(userId);

        activityService.record(
                workspaceId,
                null,
                userId,
                actorName(userId),
                ActivityAction.INVITATION_ACCEPTED,
                "INVITATION",
                invitation.getId().toString(),
                Map.of("role", invitation.getRole().name()));
        log.info(
                "workspace_invitation_accepted workspace={} invitation={} user={} role={}",
                workspaceId,
                invitation.getId(),
                userId,
                invitation.getRole());
    }

    // ============================================================ Helpers

    private String generateToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private InvitationResponse toResponse(WorkspaceInvitation invitation) {
        String inviteUrl = properties.frontendUrl() + "/invite/" + invitation.getToken();
        return new InvitationResponse(
                invitation.getId(),
                invitation.getEmail(),
                invitation.getGithubUsername(),
                invitation.getRole(),
                invitation.getStatus().name(),
                inviteUrl,
                invitation.getExpiresAt(),
                invitation.getCreatedAt());
    }

    private String actorName(UUID userId) {
        if (userId == null) {
            return "unknown";
        }
        return userRepository.findById(userId).map(User::displayName).orElse("unknown");
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
