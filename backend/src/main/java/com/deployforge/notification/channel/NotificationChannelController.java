package com.deployforge.notification.channel;

import com.deployforge.notification.channel.NotificationChannelDtos.ChannelResponse;
import com.deployforge.notification.channel.NotificationChannelDtos.CreateChannelRequest;
import com.deployforge.notification.channel.NotificationChannelDtos.TestResult;
import com.deployforge.notification.channel.NotificationChannelDtos.UpdateChannelRequest;
import com.deployforge.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Manage a workspace's Slack / Discord notification channels. All actions require the
 * MANAGE_WORKSPACE permission, enforced in the service.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/notification-channels")
@Tag(name = "Notification channels", description = "Slack / Discord webhooks for deployment events")
public class NotificationChannelController {

    private final NotificationChannelService service;

    public NotificationChannelController(NotificationChannelService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "List notification channels in the workspace")
    public List<ChannelResponse> list(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID workspaceId) {
        return service.list(workspaceId, user.userId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a Slack or Discord webhook")
    public ChannelResponse create(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody CreateChannelRequest request) {
        return service.create(workspaceId, user.userId(), request);
    }

    @PatchMapping("/{channelId}")
    @Operation(summary = "Update a channel's settings or rotate its webhook URL")
    public ChannelResponse update(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID workspaceId,
            @PathVariable UUID channelId,
            @Valid @RequestBody UpdateChannelRequest request) {
        return service.update(workspaceId, user.userId(), channelId, request);
    }

    @PostMapping("/{channelId}/test")
    @Operation(summary = "Send a sample message to confirm the webhook works")
    public TestResult test(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID workspaceId,
            @PathVariable UUID channelId) {
        return new TestResult(service.sendTest(workspaceId, user.userId(), channelId));
    }

    @DeleteMapping("/{channelId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove a channel")
    public void delete(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID workspaceId,
            @PathVariable UUID channelId) {
        service.delete(workspaceId, user.userId(), channelId);
    }
}
