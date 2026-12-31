package com.deployforge.subscription;

import com.deployforge.common.error.Exceptions.PlanLimitReachedException;
import com.deployforge.config.DeployForgeProperties;
import com.deployforge.deployment.DeploymentRepository;
import com.deployforge.environment.EnvironmentRepository;
import com.deployforge.project.Project;
import com.deployforge.project.ProjectRepository;
import com.deployforge.user.User;
import com.deployforge.user.UserRepository;
import com.deployforge.workspace.Workspace;
import com.deployforge.workspace.WorkspaceMemberRepository;
import com.deployforge.workspace.WorkspaceRepository;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Enforces the per-plan resource quotas, sized by the workspace owner's plan.
 *
 * <p>Every limit is counted per workspace and sized by the workspace owner's plan, so a FREE owner's
 * workspace is capped regardless of who acts in it. A limit of {@code 0} means unlimited. Limits live
 * in configuration (see {@code deployforge.plans.*}) so they can be tuned without a redeploy.
 *
 * <p>Despite the name, this guard now covers projects, environments, members and concurrent
 * deployments - the name is kept for continuity with existing call sites and tests.
 */
@Component
public class ProjectQuotaGuard {

    private static final Logger log = LoggerFactory.getLogger(ProjectQuotaGuard.class);

    private final DeployForgeProperties properties;
    private final ProjectRepository projectRepository;
    private final WorkspaceRepository workspaceRepository;
    private final UserRepository userRepository;
    private final EnvironmentRepository environmentRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final DeploymentRepository deploymentRepository;

    public ProjectQuotaGuard(
            DeployForgeProperties properties,
            ProjectRepository projectRepository,
            WorkspaceRepository workspaceRepository,
            UserRepository userRepository,
            EnvironmentRepository environmentRepository,
            WorkspaceMemberRepository workspaceMemberRepository,
            DeploymentRepository deploymentRepository) {
        this.properties = properties;
        this.projectRepository = projectRepository;
        this.workspaceRepository = workspaceRepository;
        this.userRepository = userRepository;
        this.environmentRepository = environmentRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.deploymentRepository = deploymentRepository;
    }

    // ============================================================ Projects

    /**
     * @throws PlanLimitReachedException when the workspace is already at its plan's project cap
     */
    public void requireCanCreateProject(UUID workspaceId) {
        int limit = maxProjectsFor(workspaceId);
        if (limit <= 0) {
            return; // unlimited
        }
        long used = projectRepository.countByWorkspaceId(workspaceId);
        if (used >= limit) {
            log.info("project_quota_reached workspace={} used={} limit={}", workspaceId, used, limit);
            throw new PlanLimitReachedException(
                    "You've reached the "
                            + limit
                            + "-project limit on the free plan. Paid plans with more projects are coming soon - "
                            + "in the meantime, remove a project or contact us for a higher limit.");
        }
    }

    /** The project cap for the plan of the given workspace's owner. */
    public int maxProjectsFor(UUID workspaceId) {
        return planFor(workspaceId) == Plan.FREE ? properties.plans().freeMaxProjects() : 0;
    }

    // ============================================================ Environments

    /**
     * @throws PlanLimitReachedException when the project is already at its plan's environment cap
     */
    public void requireCanCreateEnvironment(UUID projectId) {
        UUID workspaceId = workspaceIdForProject(projectId);
        int limit = maxEnvironmentsForWorkspace(workspaceId);
        if (limit <= 0) {
            return;
        }
        long used = environmentRepository.countByProjectId(projectId);
        if (used >= limit) {
            log.info(
                    "environment_quota_reached project={} workspace={} used={} limit={}",
                    projectId,
                    workspaceId,
                    used,
                    limit);
            throw new PlanLimitReachedException(
                    "You've reached the "
                            + limit
                            + "-environment limit per project on the free plan. Remove an environment or upgrade "
                            + "once paid plans are available.");
        }
    }

    /** Environment cap per project for the given project's workspace owner plan. */
    public int maxEnvironmentsForProject(UUID projectId) {
        return maxEnvironmentsForWorkspace(workspaceIdForProject(projectId));
    }

    /** Per-project environment cap sized by the given workspace's owner plan. */
    public int maxEnvironmentsForWorkspace(UUID workspaceId) {
        return planFor(workspaceId) == Plan.FREE
                ? properties.plans().freeMaxEnvironmentsPerProject()
                : 0;
    }

    // ============================================================ Members

    /**
     * @throws PlanLimitReachedException when the workspace is already at its plan's member cap
     */
    public void requireCanAddMember(UUID workspaceId) {
        int limit = maxMembersFor(workspaceId);
        if (limit <= 0) {
            return;
        }
        long used = workspaceMemberRepository.countByWorkspaceId(workspaceId);
        if (used >= limit) {
            log.info("member_quota_reached workspace={} used={} limit={}", workspaceId, used, limit);
            throw new PlanLimitReachedException(
                    "You've reached the "
                            + limit
                            + "-member limit on the free plan. Remove a member or upgrade once paid plans are "
                            + "available.");
        }
    }

    public int maxMembersFor(UUID workspaceId) {
        return planFor(workspaceId) == Plan.FREE ? properties.plans().freeMaxMembers() : 0;
    }

    // ============================================================ Concurrent deployments

    /**
     * @throws PlanLimitReachedException when the workspace already has as many in-flight deployments
     *     as its plan allows
     */
    public void requireCanDeploy(UUID workspaceId) {
        int limit = maxConcurrentDeploymentsFor(workspaceId);
        if (limit <= 0) {
            return;
        }
        long active = deploymentRepository.countActiveByWorkspaceId(workspaceId);
        if (active >= limit) {
            log.info(
                    "concurrent_deployment_quota_reached workspace={} active={} limit={}",
                    workspaceId,
                    active,
                    limit);
            throw new PlanLimitReachedException(
                    "You already have "
                            + active
                            + " deployment"
                            + (active == 1 ? "" : "s")
                            + " in progress, which is the free plan limit. Wait for it to finish, or upgrade once "
                            + "paid plans are available.");
        }
    }

    public int maxConcurrentDeploymentsFor(UUID workspaceId) {
        return planFor(workspaceId) == Plan.FREE
                ? properties.plans().freeMaxConcurrentDeployments()
                : 0;
    }

    // ============================================================ Helpers

    /** Resolves the plan that sizes a workspace's limits: the plan of its owner. */
    private Plan planFor(UUID workspaceId) {
        if (workspaceId == null) {
            return Plan.FREE;
        }
        return workspaceRepository
                .findById(workspaceId)
                .map(Workspace::getOwnerId)
                .flatMap(userRepository::findById)
                .map(User::getPlan)
                .orElse(Plan.FREE);
    }

    private UUID workspaceIdForProject(UUID projectId) {
        return projectRepository
                .findById(projectId)
                .map(Project::getWorkspaceId)
                .orElse(null);
    }
}
