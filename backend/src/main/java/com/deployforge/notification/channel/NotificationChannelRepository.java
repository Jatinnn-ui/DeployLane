package com.deployforge.notification.channel;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationChannelRepository extends JpaRepository<NotificationChannel, UUID> {

    List<NotificationChannel> findByWorkspaceIdOrderByCreatedAtAsc(UUID workspaceId);

    /** Enabled channels only - used by the outbound dispatcher on a deployment event. */
    List<NotificationChannel> findByWorkspaceIdAndEnabledTrue(UUID workspaceId);
}
