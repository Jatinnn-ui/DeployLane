-- Outbound notification channels (Slack / Discord webhooks) per workspace.
-- The webhook URL is a secret: it is stored AES-256-GCM encrypted, never in plaintext,
-- and is only decrypted at the moment an outbound POST is made.

CREATE TABLE notification_channels (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    provider VARCHAR(16) NOT NULL,
    name VARCHAR(100) NOT NULL,
    encrypted_webhook_url TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    notify_on_success BOOLEAN NOT NULL DEFAULT TRUE,
    notify_on_failure BOOLEAN NOT NULL DEFAULT TRUE,
    notify_on_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,

    CONSTRAINT fk_notification_channel_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);

CREATE INDEX ix_notification_channel_workspace ON notification_channels (workspace_id);
CREATE INDEX ix_notification_channel_workspace_enabled ON notification_channels (workspace_id, enabled);
