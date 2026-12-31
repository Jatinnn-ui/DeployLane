package com.deployforge.notification.channel;

import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.common.error.Exceptions.NotFoundException;
import com.deployforge.notification.channel.NotificationChannelDtos.ChannelResponse;
import com.deployforge.notification.channel.NotificationChannelDtos.CreateChannelRequest;
import com.deployforge.notification.channel.NotificationChannelDtos.UpdateChannelRequest;
import com.deployforge.security.EncryptionService;
import com.deployforge.workspace.AuthorizationService;
import com.deployforge.workspace.Permission;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * CRUD for a workspace's notification channels.
 *
 * <p>Authorization is enforced here (not just the controller) via {@link AuthorizationService}, the
 * same way {@code WorkspaceService} does. The webhook URL is encrypted on the way in and never
 * returned on the way out - see {@link NotificationChannel} for why.
 */
@Service
@Transactional(readOnly = true)
public class NotificationChannelService {

    private static final Logger log = LoggerFactory.getLogger(NotificationChannelService.class);
    private static final int MAX_CHANNELS_PER_WORKSPACE = 20;

    private final NotificationChannelRepository repository;
    private final EncryptionService encryptionService;
    private final AuthorizationService authorization;
    private final NotificationWebhookService webhookService;

    public NotificationChannelService(
            NotificationChannelRepository repository,
            EncryptionService encryptionService,
            AuthorizationService authorization,
            NotificationWebhookService webhookService) {
        this.repository = repository;
        this.encryptionService = encryptionService;
        this.authorization = authorization;
        this.webhookService = webhookService;
    }

    public List<ChannelResponse> list(UUID workspaceId, UUID userId) {
        authorization.require(workspaceId, userId, Permission.MANAGE_WORKSPACE);
        return repository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId).stream()
                .map(ChannelResponse::from)
                .toList();
    }

    @Transactional
    public ChannelResponse create(UUID workspaceId, UUID userId, CreateChannelRequest request) {
        authorization.require(workspaceId, userId, Permission.MANAGE_WORKSPACE);

        validateWebhookUrl(request.provider(), request.webhookUrl());

        if (repository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId).size()
                >= MAX_CHANNELS_PER_WORKSPACE) {
            throw new BadRequestException(
                    "A workspace may have at most " + MAX_CHANNELS_PER_WORKSPACE + " notification channels");
        }

        NotificationChannel channel =
                new NotificationChannel(
                        workspaceId,
                        request.provider(),
                        request.name().trim(),
                        encryptionService.encrypt(request.webhookUrl().trim()),
                        request.notifyOnSuccess() == null || request.notifyOnSuccess(),
                        request.notifyOnFailure() == null || request.notifyOnFailure(),
                        request.notifyOnCancelled() != null && request.notifyOnCancelled());
        repository.save(channel);
        log.info(
                "notification_channel_created workspace={} channel={} provider={}",
                workspaceId,
                channel.getId(),
                channel.getProvider());
        return ChannelResponse.from(channel);
    }

    @Transactional
    public ChannelResponse update(
            UUID workspaceId, UUID userId, UUID channelId, UpdateChannelRequest request) {
        authorization.require(workspaceId, userId, Permission.MANAGE_WORKSPACE);
        NotificationChannel channel = requireChannel(workspaceId, channelId);

        if (request.name() != null && !request.name().isBlank()) {
            channel.setName(request.name().trim());
        }
        if (request.webhookUrl() != null && !request.webhookUrl().isBlank()) {
            validateWebhookUrl(channel.getProvider(), request.webhookUrl());
            channel.setEncryptedWebhookUrl(encryptionService.encrypt(request.webhookUrl().trim()));
        }
        if (request.enabled() != null) {
            channel.setEnabled(request.enabled());
        }
        if (request.notifyOnSuccess() != null) {
            channel.setNotifyOnSuccess(request.notifyOnSuccess());
        }
        if (request.notifyOnFailure() != null) {
            channel.setNotifyOnFailure(request.notifyOnFailure());
        }
        if (request.notifyOnCancelled() != null) {
            channel.setNotifyOnCancelled(request.notifyOnCancelled());
        }
        log.info("notification_channel_updated workspace={} channel={}", workspaceId, channelId);
        return ChannelResponse.from(channel);
    }

    @Transactional
    public void delete(UUID workspaceId, UUID userId, UUID channelId) {
        authorization.require(workspaceId, userId, Permission.MANAGE_WORKSPACE);
        NotificationChannel channel = requireChannel(workspaceId, channelId);
        repository.delete(channel);
        log.info("notification_channel_deleted workspace={} channel={}", workspaceId, channelId);
    }

    /** Sends a sample message so the user can confirm the webhook URL is valid. */
    public boolean sendTest(UUID workspaceId, UUID userId, UUID channelId) {
        authorization.require(workspaceId, userId, Permission.MANAGE_WORKSPACE);
        NotificationChannel channel = requireChannel(workspaceId, channelId);
        DeploymentNotification sample =
                new DeploymentNotification(
                        DeploymentNotification.Outcome.SUCCESS,
                        "Test project",
                        1,
                        "main",
                        "0000000",
                        "https://example.com",
                        "This is a test notification from DeployForge.");
        return webhookService.sendTest(channel, sample);
    }

    private NotificationChannel requireChannel(UUID workspaceId, UUID channelId) {
        NotificationChannel channel =
                repository
                        .findById(channelId)
                        .orElseThrow(() -> NotFoundException.of("Notification channel", channelId));
        if (!channel.getWorkspaceId().equals(workspaceId)) {
            throw NotFoundException.of("Notification channel", channelId);
        }
        return channel;
    }

    /** A light sanity check that the URL at least looks like the provider's webhook host. */
    private void validateWebhookUrl(NotificationProvider provider, String url) {
        String trimmed = url == null ? "" : url.trim();
        if (!trimmed.startsWith("https://")) {
            throw new BadRequestException("Webhook URL must start with https://");
        }
        boolean looksRight =
                switch (provider) {
                    case SLACK -> trimmed.contains("hooks.slack.com");
                    case DISCORD -> trimmed.contains("discord.com/api/webhooks")
                            || trimmed.contains("discordapp.com/api/webhooks");
                };
        if (!looksRight) {
            throw new BadRequestException(
                    "That doesn't look like a "
                            + provider
                            + " webhook URL. Paste the full incoming-webhook URL from "
                            + provider
                            + ".");
        }
    }
}
