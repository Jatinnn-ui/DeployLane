package com.deployforge.notification.channel;

/**
 * The outcome of a deployment, in the shape the webhook dispatcher needs to build a chat message.
 * Decoupled from {@code DeploymentContext} so the dispatcher does not reach into the pipeline's
 * internals and so it can be constructed from a "test" request too.
 */
public record DeploymentNotification(
        Outcome outcome,
        String projectName,
        long deploymentNumber,
        String branch,
        String commitSha,
        String url,
        String detail) {

    public enum Outcome {
        SUCCESS,
        FAILURE,
        CANCELLED
    }
}
