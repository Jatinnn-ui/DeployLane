package com.deployforge.notification.channel;

import com.deployforge.common.jpa.AuditedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;

/**
 * A configured outbound notification destination for a workspace - a Slack or Discord incoming
 * webhook that deployment events are posted to.
 *
 * <p>{@code encryptedWebhookUrl} holds an AES-256-GCM ciphertext. Like environment variables, there
 * is deliberately no plaintext column and the URL is never returned from an API: it is a secret that
 * grants posting rights to someone's channel. It is decrypted only at the moment of an outbound POST.
 */
@Entity
@Table(name = "notification_channels")
public class NotificationChannel extends AuditedEntity {

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Enumerated(EnumType.STRING)
    @Column(name = "provider", nullable = false, length = 16)
    private NotificationProvider provider;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "encrypted_webhook_url", nullable = false, columnDefinition = "text")
    private String encryptedWebhookUrl;

    @Column(name = "enabled", nullable = false)
    private boolean enabled = true;

    @Column(name = "notify_on_success", nullable = false)
    private boolean notifyOnSuccess = true;

    @Column(name = "notify_on_failure", nullable = false)
    private boolean notifyOnFailure = true;

    @Column(name = "notify_on_cancelled", nullable = false)
    private boolean notifyOnCancelled = false;

    protected NotificationChannel() {}

    public NotificationChannel(
            UUID workspaceId,
            NotificationProvider provider,
            String name,
            String encryptedWebhookUrl,
            boolean notifyOnSuccess,
            boolean notifyOnFailure,
            boolean notifyOnCancelled) {
        this.workspaceId = workspaceId;
        this.provider = provider;
        this.name = name;
        this.encryptedWebhookUrl = encryptedWebhookUrl;
        this.enabled = true;
        this.notifyOnSuccess = notifyOnSuccess;
        this.notifyOnFailure = notifyOnFailure;
        this.notifyOnCancelled = notifyOnCancelled;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public NotificationProvider getProvider() {
        return provider;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEncryptedWebhookUrl() {
        return encryptedWebhookUrl;
    }

    public void setEncryptedWebhookUrl(String encryptedWebhookUrl) {
        this.encryptedWebhookUrl = encryptedWebhookUrl;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public boolean isNotifyOnSuccess() {
        return notifyOnSuccess;
    }

    public void setNotifyOnSuccess(boolean notifyOnSuccess) {
        this.notifyOnSuccess = notifyOnSuccess;
    }

    public boolean isNotifyOnFailure() {
        return notifyOnFailure;
    }

    public void setNotifyOnFailure(boolean notifyOnFailure) {
        this.notifyOnFailure = notifyOnFailure;
    }

    public boolean isNotifyOnCancelled() {
        return notifyOnCancelled;
    }

    public void setNotifyOnCancelled(boolean notifyOnCancelled) {
        this.notifyOnCancelled = notifyOnCancelled;
    }
}
