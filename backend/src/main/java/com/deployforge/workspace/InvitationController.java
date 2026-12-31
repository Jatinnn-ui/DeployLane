package com.deployforge.workspace;

import com.deployforge.security.AuthenticatedUser;
import com.deployforge.workspace.dto.WorkspaceDtos.InvitationPreview;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Accepting an invitation is keyed by its token, not by a workspace the caller already belongs to -
 * so these endpoints live apart from {@link WorkspaceController}. Both require authentication: the
 * invitee must sign in before they can preview or accept.
 */
@RestController
@RequestMapping("/api/v1/invitations")
@Tag(name = "Invitations", description = "Preview and accept a workspace invitation by its token")
public class InvitationController {

    private final WorkspaceInvitationService invitationService;

    public InvitationController(WorkspaceInvitationService invitationService) {
        this.invitationService = invitationService;
    }

    @GetMapping("/{token}")
    @Operation(summary = "Preview an invitation before accepting it")
    public InvitationPreview preview(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable String token) {
        return invitationService.preview(token, user.userId());
    }

    @PostMapping("/{token}/accept")
    @Operation(
            summary = "Accept an invitation and join the workspace",
            description = "Single-use. The caller becomes a member with the invited role.")
    public ResponseEntity<Void> accept(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable String token) {
        invitationService.accept(token, user.userId());
        return ResponseEntity.noContent().build();
    }
}
