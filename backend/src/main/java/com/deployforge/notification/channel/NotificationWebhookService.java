package com.deployforge.notification.channel;

import com.deployforge.config.HttpClientConfig;
import com.deployforge.security.EncryptionService;
import com.deployforge.security.SecretRedactionService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Delivers deployment outcomes to a workspace's configured Slack / Discord webhooks.
 *
 * <p>Delivery is strictly best-effort: this class mirrors {@code NotificationService.notifyWorkspace}
 * in that it must NEVER throw into a deployment. A chat provider being down, slow, or rejecting the
 * request is logged and swallowed - the deploy already succeeded or failed on its own merits.
 *
 * <p>The webhook URL is a secret and is decrypted only here, immediately before the POST. It is never
 * logged, never returned from an API, and never put in a message body.
 */
@Service
public class NotificationWebhookService {

    private static final Logger log = LoggerFactory.getLogger(NotificationWebhookService.class);

    private final NotificationChannelRepository channelRepository;
    private final EncryptionService encryptionService;
    private final SecretRedactionService redaction;
    private final RestClient restClient;

    public NotificationWebhookService(
            NotificationChannelRepository channelRepository,
            EncryptionService encryptionService,
            SecretRedactionService redaction,
            @Qualifier(HttpClientConfig.NOTIFICATION_WEBHOOK_CLIENT) RestClient restClient) {
        this.channelRepository = channelRepository;
        this.encryptionService = encryptionService;
        this.redaction = redaction;
        this.restClient = restClient;
    }

    /**
     * Fans a deployment outcome out to every enabled channel in the workspace that opted in to this
     * event type. Each channel is delivered independently so one failing webhook never blocks another.
     */
    @Transactional(readOnly = true)
    public void dispatch(UUID workspaceId, DeploymentNotification notification) {
        List<NotificationChannel> channels;
        try {
            channels = channelRepository.findByWorkspaceIdAndEnabledTrue(workspaceId);
        } catch (RuntimeException e) {
            log.warn("notification_channel_lookup_failed workspace={} reason={}", workspaceId, e.getMessage());
            return;
        }
        for (NotificationChannel channel : channels) {
            if (!wantsEvent(channel, notification.outcome())) {
                continue;
            }
            deliverQuietly(channel, notification);
        }
    }

    /**
     * Sends a single message to one channel, used by the "send test" API action. Returns true on a
     * 2xx, false otherwise - the caller surfaces this so the user knows the webhook URL works.
     */
    public boolean sendTest(NotificationChannel channel, DeploymentNotification notification) {
        try {
            post(channel, notification);
            return true;
        } catch (RuntimeException e) {
            log.warn(
                    "notification_test_failed channel={} provider={} reason={}",
                    channel.getId(),
                    channel.getProvider(),
                    e.getMessage());
            return false;
        }
    }

    private void deliverQuietly(NotificationChannel channel, DeploymentNotification notification) {
        try {
            post(channel, notification);
            log.info(
                    "notification_webhook_sent channel={} provider={} outcome={}",
                    channel.getId(),
                    channel.getProvider(),
                    notification.outcome());
        } catch (RuntimeException e) {
            log.warn(
                    "notification_webhook_failed channel={} provider={} reason={}",
                    channel.getId(),
                    channel.getProvider(),
                    e.getMessage());
        }
    }

    private void post(NotificationChannel channel, DeploymentNotification notification) {
        String webhookUrl = encryptionService.decrypt(channel.getEncryptedWebhookUrl());
        Map<String, Object> body = buildPayload(channel.getProvider(), notification);
        try {
            restClient
                    .post()
                    .uri(webhookUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException e) {
            // Re-thrown as a plain runtime exception so no provider internals / URL leak upward.
            throw new RuntimeException("webhook POST failed: " + e.getMessage());
        }
    }

    private boolean wantsEvent(NotificationChannel channel, DeploymentNotification.Outcome outcome) {
        return switch (outcome) {
            case SUCCESS -> channel.isNotifyOnSuccess();
            case FAILURE -> channel.isNotifyOnFailure();
            case CANCELLED -> channel.isNotifyOnCancelled();
        };
    }

    /** Slack wants {@code {"text": ...}}; Discord wants {@code {"content": ...}}. */
    private Map<String, Object> buildPayload(
            NotificationProvider provider, DeploymentNotification notification) {
        String text = formatMessage(notification);
        return switch (provider) {
            case SLACK -> Map.of("text", text);
            case DISCORD -> Map.of("content", text);
        };
    }

    private String formatMessage(DeploymentNotification n) {
        String emoji =
                switch (n.outcome()) {
                    case SUCCESS -> ":white_check_mark:";
                    case FAILURE -> ":x:";
                    case CANCELLED -> ":warning:";
                };
        String verb =
                switch (n.outcome()) {
                    case SUCCESS -> "deployed successfully";
                    case FAILURE -> "failed to deploy";
                    case CANCELLED -> "deployment was cancelled";
                };

        StringBuilder sb = new StringBuilder();
        sb.append(emoji)
                .append(" *")
                .append(n.projectName())
                .append("* ")
                .append(verb)
                .append(" (deployment #")
                .append(n.deploymentNumber())
                .append(")");
        if (n.branch() != null && !n.branch().isBlank()) {
            sb.append("\nBranch: `").append(n.branch()).append("`");
        }
        if (n.commitSha() != null && !n.commitSha().isBlank()) {
            sb.append("  Commit: `").append(shortSha(n.commitSha())).append("`");
        }
        if (n.outcome() == DeploymentNotification.Outcome.SUCCESS
                && n.url() != null
                && !n.url().isBlank()) {
            sb.append("\n").append(n.url());
        }
        if (n.detail() != null && !n.detail().isBlank()) {
            // The detail on a failure can contain log fragments - redact any secrets first.
            sb.append("\n> ").append(redaction.redact(n.detail()));
        }
        return sb.toString();
    }

    private String shortSha(String sha) {
        return sha.length() > 7 ? sha.substring(0, 7) : sha;
    }
}
