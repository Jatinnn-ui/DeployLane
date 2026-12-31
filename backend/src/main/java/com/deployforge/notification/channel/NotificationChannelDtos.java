package com.deployforge.notification.channel;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/** Request and response shapes for notification channel management. */
public class NotificationChannelDtos {

    private NotificationChannelDtos() {}

    public record CreateChannelRequest(
            @NotNull NotificationProvider provider,
            @NotBlank @Size(max = 100) String name,
            @NotBlank String webhookUrl,
            Boolean notifyOnSuccess,
            Boolean notifyOnFailure,
            Boolean notifyOnCancelled) {}

    public record UpdateChannelRequest(
            @Size(max = 100) String name,
            String webhookUrl,
            Boolean enabled,
            Boolean notifyOnSuccess,
            Boolean notifyOnFailure,
            Boolean notifyOnCancelled) {}

    /**
     * A channel as returned to the client. The webhook URL is deliberately absent: it is a secret
     * that can never be read back, only replaced.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ChannelResponse(
            UUID id,
            NotificationProvider provider,
            String name,
            boolean enabled,
            boolean notifyOnSuccess,
            boolean notifyOnFailure,
            boolean notifyOnCancelled,
            Instant createdAt,
            Instant updatedAt) {

        public static ChannelResponse from(NotificationChannel c) {
            return new ChannelResponse(
                    c.getId(),
                    c.getProvider(),
                    c.getName(),
                    c.isEnabled(),
                    c.isNotifyOnSuccess(),
                    c.isNotifyOnFailure(),
                    c.isNotifyOnCancelled(),
                    c.getCreatedAt(),
                    c.getUpdatedAt());
        }
    }

    public record TestResult(boolean delivered) {}
}
