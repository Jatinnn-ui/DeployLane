package com.deployforge.workspace;

import com.deployforge.common.jpa.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A pending invitation to join a workspace, carried by an opaque token in a shareable link.
 *
 * <p>Expiry is derived from {@link #expiresAt} rather than stored as a status, so there is no job
 * needed to flip rows to EXPIRED - {@link #isAcceptable()} answers the question at the moment of use.
 */
@Entity
@Table(name = "workspace_invitations")
public class WorkspaceInvitation extends BaseEntity {

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(name = "email", length = 320)
    private String email;

    @Column(name = "github_username", length = 100)
    private String githubUsername;

    @Enumerated(EnumType.STRING)
    @Column(name = "role", nullable = false, length = 32)
    private WorkspaceRole role;

    @Column(name = "token", nullable = false, length = 64)
    private String token;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private InvitationStatus status = InvitationStatus.PENDING;

    @Column(name = "invited_by_user_id")
    private UUID invitedByUserId;

    @Column(name = "accepted_by_user_id")
    private UUID acceptedByUserId;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    protected WorkspaceInvitation() {}

    public WorkspaceInvitation(
            UUID workspaceId,
            String email,
            String githubUsername,
            WorkspaceRole role,
            String token,
            UUID invitedByUserId,
            Instant expiresAt) {
        this.workspaceId = workspaceId;
        this.email = email;
        this.githubUsername = githubUsername;
        this.role = role;
        this.token = token;
        this.status = InvitationStatus.PENDING;
        this.invitedByUserId = invitedByUserId;
        this.expiresAt = expiresAt;
    }

    /** True when the invite can still be accepted: pending and not past its expiry. */
    public boolean isAcceptable() {
        return status == InvitationStatus.PENDING && Instant.now().isBefore(expiresAt);
    }

    public boolean isExpired() {
        return status == InvitationStatus.PENDING && !Instant.now().isBefore(expiresAt);
    }

    public void markAccepted(UUID acceptedByUserId) {
        this.status = InvitationStatus.ACCEPTED;
        this.acceptedByUserId = acceptedByUserId;
    }

    public void markRevoked() {
        this.status = InvitationStatus.REVOKED;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public String getEmail() {
        return email;
    }

    public String getGithubUsername() {
        return githubUsername;
    }

    public WorkspaceRole getRole() {
        return role;
    }

    public String getToken() {
        return token;
    }

    public InvitationStatus getStatus() {
        return status;
    }

    public UUID getInvitedByUserId() {
        return invitedByUserId;
    }

    public UUID getAcceptedByUserId() {
        return acceptedByUserId;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }
}
