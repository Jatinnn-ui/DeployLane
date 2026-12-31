package com.deployforge.project;

import com.deployforge.project.CustomDomainDtos.*;
import com.deployforge.security.AuthenticatedUser;
import com.deployforge.workspace.Permission;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * API endpoints for custom domain management. Users can add their own domains, verify ownership,
 * and revoke domains.
 */
@RestController
@RequestMapping("/api/v1/projects/{projectId}/domains")
public class CustomDomainController {

    private final CustomDomainService customDomainService;
    private final ProjectAccessGuard projectAccessGuard;

    public CustomDomainController(
            CustomDomainService customDomainService,
            ProjectAccessGuard projectAccessGuard) {
        this.customDomainService = customDomainService;
        this.projectAccessGuard = projectAccessGuard;
    }

    /**
     * Adds a custom domain to the project.
     *
     * @param projectId The project ID
     * @param request The domain to add
     * @return The domain with verification instructions
     */
    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<CustomDomainResponse> addCustomDomain(
            @PathVariable UUID projectId,
            @RequestBody AddCustomDomainRequest request,
            @AuthenticationPrincipal AuthenticatedUser user) {
        projectAccessGuard.require(projectId, user.userId(), Permission.MANAGE_PROJECT);

        try {
            CustomDomain domain = customDomainService.addCustomDomain(projectId, request.domain());
            CustomDomainResponse response = CustomDomainDtos.toResponse(domain, true);
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (CustomDomainService.CustomDomainException e) {
            return ResponseEntity.badRequest()
                    .body(CustomDomainResponse.error(e.getMessage()));
        }
    }

    /**
     * Verifies a domain by checking for the DNS TXT record.
     *
     * @param projectId The project ID
     * @param domainId The domain ID to verify
     * @return The updated domain with status VERIFIED (or error)
     */
    @PostMapping("/{domainId}/verify")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<CustomDomainResponse> verifyDomain(
            @PathVariable UUID projectId,
            @PathVariable UUID domainId,
            @AuthenticationPrincipal AuthenticatedUser user) {
        projectAccessGuard.require(projectId, user.userId(), Permission.MANAGE_PROJECT);

        try {
            customDomainService.verifyDomain(projectId, domainId);
            CustomDomain domain = customDomainService.listCustomDomains(projectId).stream()
                    .filter(d -> d.getId().equals(domainId))
                    .findFirst()
                    .orElseThrow(() -> new CustomDomainService.CustomDomainException("Domain not found"));
            CustomDomainResponse response = CustomDomainDtos.toResponse(domain, false);
            return ResponseEntity.ok(response);
        } catch (CustomDomainService.CustomDomainException e) {
            return ResponseEntity.badRequest()
                    .body(CustomDomainResponse.error(e.getMessage()));
        }
    }

    /**
     * Lists all custom domains for the project.
     *
     * @param projectId The project ID
     * @return List of domains
     */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<CustomDomainResponse>> listCustomDomains(
            @PathVariable UUID projectId,
            @AuthenticationPrincipal AuthenticatedUser user) {
        projectAccessGuard.require(projectId, user.userId(), Permission.VIEW_PROJECT);

        List<CustomDomain> domains = customDomainService.listCustomDomains(projectId);
        List<CustomDomainResponse> response =
                domains.stream().map(domain -> CustomDomainDtos.toResponse(domain, true)).toList();
        return ResponseEntity.ok(response);
    }

    /**
     * Revokes (deletes) a custom domain.
     *
     * @param projectId The project ID
     * @param domainId The domain ID to revoke
     */
    @DeleteMapping("/{domainId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> revokeCustomDomain(
            @PathVariable UUID projectId,
            @PathVariable UUID domainId,
            @AuthenticationPrincipal AuthenticatedUser user) {
        projectAccessGuard.require(projectId, user.userId(), Permission.MANAGE_PROJECT);

        try {
            customDomainService.revokeCustomDomain(projectId, domainId);
            return ResponseEntity.noContent().build();
        } catch (CustomDomainService.CustomDomainException e) {
            return ResponseEntity.notFound().build();
        }
    }
}
