package com.deployforge.subscription.dto;

/** Plan + subscription API payloads. */
public final class PlanDtos {

    private PlanDtos() {}

    /**
     * One advertised plan for the pricing page. {@code maxProjects} of 0 means unlimited;
     * {@code comingSoon} tiers cannot be selected yet.
     */
    public record PlanInfo(String id, String name, int maxProjects, boolean comingSoon, boolean active) {}

    /**
     * The caller's current plan and how much of it they are using, for their primary workspace.
     * Limits of 0 mean unlimited. {@code maxEnvironmentsPerProject} is a per-project allowance (not a
     * workspace total), so it is reported as a limit only, without a usage count.
     */
    public record AccountPlanResponse(
            String plan,
            String planName,
            int maxProjects,
            long projectsUsed,
            int maxMembers,
            long membersUsed,
            int maxConcurrentDeployments,
            long concurrentDeploymentsUsed,
            int maxEnvironmentsPerProject,
            boolean upgradeAvailable) {}
}
