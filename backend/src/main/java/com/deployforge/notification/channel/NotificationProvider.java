package com.deployforge.notification.channel;

/** Outbound notification destinations. Each shapes its webhook payload differently. */
public enum NotificationProvider {
    /** Slack incoming webhook. Expects a JSON body of {@code {"text": "..."}}. */
    SLACK,
    /** Discord webhook. Expects a JSON body of {@code {"content": "..."}}. */
    DISCORD
}
