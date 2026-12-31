package com.deployforge.runtime.docker;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Labels stamped on every image and container DeployForge creates.
 *
 * <p>This is what makes cleanup safe. The scheduled reaper only ever touches resources carrying
 * {@code deployforge.managed=true}; it never runs {@code docker system prune}, because the Docker
 * engine it talks to also runs the user's own unrelated containers.
 */
public final class DockerLabels {

    public static final String MANAGED = "deployforge.managed";
    public static final String PROJECT_ID = "deployforge.projectId";
    public static final String PROJECT_SLUG = "deployforge.projectSlug";
    public static final String ENVIRONMENT_ID = "deployforge.environmentId";
    public static final String DEPLOYMENT_ID = "deployforge.deploymentId";
    public static final String DEPLOYMENT_NUMBER = "deployforge.deploymentNumber";
    public static final String COMMIT_SHA = "deployforge.commitSha";
    public static final String CREATED_AT = "deployforge.createdAt";

    private DockerLabels() {}

    public static Map<String, String> forDeployment(
            UUID projectId,
            String projectSlug,
            UUID environmentId,
            UUID deploymentId,
            int deploymentNumber,
            String commitSha) {
        Map<String, String> labels = new LinkedHashMap<>();
        labels.put(MANAGED, "true");
        labels.put(PROJECT_ID, String.valueOf(projectId));
        labels.put(PROJECT_SLUG, projectSlug == null ? "" : projectSlug);
        labels.put(ENVIRONMENT_ID, String.valueOf(environmentId));
        labels.put(DEPLOYMENT_ID, String.valueOf(deploymentId));
        labels.put(DEPLOYMENT_NUMBER, String.valueOf(deploymentNumber));
        labels.put(COMMIT_SHA, commitSha == null ? "" : commitSha);
        labels.put(CREATED_AT, java.time.Instant.now().toString());
        return labels;
    }

    public static Map<String, String> managedFilter() {
        return Map.of(MANAGED, "true");
    }

    /**
     * Traefik auto-discovery labels. When the routing mode is {@code traefik}, these are added to
     * every application container so Traefik picks them up and routes
     * {@code https://<slug>.<baseDomain>} to the container's exposed port.
     */
    public static Map<String, String> traefikLabels(
            String projectSlug, int containerPort, String baseDomain) {
        String routerName = "df-" + projectSlug;
        Map<String, String> labels = new LinkedHashMap<>();
        labels.put("traefik.enable", "true");
        // Tell Traefik which network to reach the container on; app containers can be attached to
        // more than one network, and Traefik must pick the shared application network.
        labels.put("traefik.docker.network", "deployforge-apps");
        labels.put(
                "traefik.http.routers." + routerName + ".rule",
                "Host(`" + projectSlug + "." + baseDomain + "`)");
        // Plain HTTP entrypoint. TLS is terminated at the Cloudflare edge and the request is
        // forwarded to this node over the tunnel as HTTP, so no certresolver is needed here.
        labels.put("traefik.http.routers." + routerName + ".entrypoints", "web");
        labels.put(
                "traefik.http.services." + routerName + ".loadbalancer.server.port",
                String.valueOf(containerPort));
        return labels;
    }

    /**
     * Adds Traefik labels for a custom domain. The domain routing is added to the existing labels map.
     *
     * <p>Note: TLS certificate handling for custom domains requires Traefik's file provider or a separate
     * cert-loading mechanism. For MVP, this method adds the routing labels; production deployment would
     * integrate with Traefik's cert storage.
     */
    public static void addCustomDomainTraefikLabels(
            Map<String, String> labels, String customDomain, int containerPort) {
        // Sanitize domain for router name (replace dots with hyphens)
        String routerName = "df-custom-" + customDomain.replace(".", "-");

        // Host rule: match both the domain and its wildcard subdomain
        labels.put(
                "traefik.http.routers." + routerName + ".rule",
                "Host(`" + customDomain + "`,`*." + customDomain + "`)");
        labels.put("traefik.http.routers." + routerName + ".entrypoints", "websecure");
        labels.put("traefik.http.routers." + routerName + ".tls", "true");

        // Service routing: same container port as the system domain
        labels.put(
                "traefik.http.services." + routerName + ".loadbalancer.server.port",
                String.valueOf(containerPort));
    }
}
