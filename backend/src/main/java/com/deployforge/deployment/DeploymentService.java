package com.deployforge.deployment;

import com.deployforge.activity.ActivityAction;
import com.deployforge.activity.ActivityService;
import com.deployforge.common.api.PageResponse;
import com.deployforge.common.error.ErrorCode;
import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.common.error.Exceptions.InvalidStateException;
import com.deployforge.common.error.Exceptions.NotFoundException;
import com.deployforge.common.util.Validators;
import com.deployforge.config.DeployForgeProperties;
import com.deployforge.credit.CreditService;
import com.deployforge.credit.CreditTransactionReason;
import com.deployforge.referral.ReferralService;
import com.deployforge.deployment.dto.DeploymentDtos.CreateDeploymentRequest;
import com.deployforge.deployment.dto.DeploymentDtos.DeploymentResponse;
import com.deployforge.deployment.dto.DeploymentDtos.DeploymentSummaryResponse;
import com.deployforge.deployment.dto.DeploymentDtos.QueueStatusResponse;
import com.deployforge.deployment.dto.DeploymentDtos.RollbackCandidate;
import com.deployforge.deployment.dto.DeploymentDtos.StepResponse;
import com.deployforge.deployment.queue.DeploymentQueue;
import com.deployforge.environment.Environment;
import com.deployforge.environment.EnvironmentRepository;
import com.deployforge.environment.EnvironmentType;
import com.deployforge.project.Project;
import com.deployforge.project.ProjectAccessGuard;
import com.deployforge.project.ProjectStatus;
import com.deployforge.security.RateLimitService;
import com.deployforge.user.User;
import com.deployforge.user.UserRepository;
import com.deployforge.workspace.Permission;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * The deployment API's service layer: create, inspect, cancel, redeploy and roll back.
 *
 * <p>Creating a deployment is deliberately cheap. It validates, snapshots the project's build
 * configuration onto the new row, persists it as {@code QUEUED} and hands the id to the queue. All the
 * slow work happens in {@code DeploymentWorker}. That is what lets {@code POST /deployments} answer in
 * milliseconds and lets the browser follow progress over WebSocket instead of holding a request open.
 */
@Service
public class DeploymentService {

    private static final Logger log = LoggerFactory.getLogger(DeploymentService.class);
    private static final int NUMBER_ALLOCATION_ATTEMPTS = 5;
    private static final int MAX_ROLLBACK_CANDIDATES = 20;

    private final DeploymentRepository deploymentRepository;
    private final DeploymentStepRepository stepRepository;
    private final EnvironmentRepository environmentRepository;
    private final ProjectAccessGuard accessGuard;
    private final DeploymentQueue queue;
    private final DeploymentMapper mapper;
    private final DeploymentStateService stateService;
    private final DeploymentPromotionService promotionService;
    private final UserRepository userRepository;
    private final ActivityService activityService;
    private final RateLimitService rateLimitService;
    private final DeployForgeProperties properties;
    private final com.deployforge.auth.DeployAllowlistGuard deployAllowlistGuard;
    private final CreditService creditService;
    private final ReferralService referralService;
    private final com.deployforge.subscription.ProjectQuotaGuard quotaGuard;

    public DeploymentService(
            DeploymentRepository deploymentRepository,
            DeploymentStepRepository stepRepository,
            EnvironmentRepository environmentRepository,
            ProjectAccessGuard accessGuard,
            DeploymentQueue queue,
            DeploymentMapper mapper,
            DeploymentStateService stateService,
            DeploymentPromotionService promotionService,
            UserRepository userRepository,
            ActivityService activityService,
            RateLimitService rateLimitService,
            DeployForgeProperties properties,
            com.deployforge.auth.DeployAllowlistGuard deployAllowlistGuard,
            CreditService creditService,
            ReferralService referralService,
            com.deployforge.subscription.ProjectQuotaGuard quotaGuard) {
        this.deploymentRepository = deploymentRepository;
        this.stepRepository = stepRepository;
        this.environmentRepository = environmentRepository;
        this.accessGuard = accessGuard;
        this.queue = queue;
        this.mapper = mapper;
        this.stateService = stateService;
        this.promotionService = promotionService;
        this.userRepository = userRepository;
        this.activityService = activityService;
        this.rateLimitService = rateLimitService;
        this.properties = properties;
        this.deployAllowlistGuard = deployAllowlistGuard;
        this.creditService = creditService;
        this.referralService = referralService;
        this.quotaGuard = quotaGuard;
    }

    // ------------------------------------------------------------------ create

    public DeploymentResponse create(UUID projectId, UUID userId, CreateDeploymentRequest request) {
        Project project = accessGuard.require(projectId, userId, Permission.DEPLOY);
        deployAllowlistGuard.requireCanDeploy(userId);
        rateLimitService.checkPerMinute(
                "deployment", userId.toString(), properties.rateLimit().deploymentPerMinute());
        quotaGuard.requireCanDeploy(project.getWorkspaceId());

        requireDeployable(project);
        Environment environment = resolveEnvironment(project, request.environmentId());
        String branch =
                StringUtils.hasText(request.branch())
                        ? Validators.requireBranch(request.branch())
                        : environment.getBranch();

        chargeForDeployment(userId, project, "MANUAL");
        Deployment deployment;
        try {
            deployment =
                    persistQueuedDeployment(
                            project,
                            environment,
                            branch,
                            DeploymentTriggerType.MANUAL,
                            userId,
                            null,
                            StringUtils.hasText(request.commitSha())
                                    ? Validators.requireCommitSha(request.commitSha())
                                    : null);
            routeAfterPersist(deployment, project, environment, userId, ActivityAction.DEPLOYMENT_CREATED);
        } catch (RuntimeException e) {
            refundDeployment(userId, project, "MANUAL");
            throw e;
        }
        // The deployer has now spent real credits on a real deploy - proof enough to pay out any
        // pending referral that brought them in.
        referralService.rewardForFirstDeploy(userId);
        return get(deployment.getId(), userId);
    }

    /**
     * Creates a deployment triggered by a webhook.
     *
     * <p>No interactive user, so authorization is by the fact that a signed webhook matched a project
     * whose environment opted into auto deploy.
     */
    public Deployment createFromWebhook(
            Project project,
            Environment environment,
            String branch,
            String commitSha,
            String commitMessage,
            String commitAuthor,
            DeploymentTriggerType triggerType) {
        requireDeployable(project);

        // Auto deploys are paid for by the project owner. If they are out of credits we skip the
        // deploy rather than fail the webhook - GitHub does not need to know, and the push is simply
        // not deployed until the owner tops up.
        UUID owner = project.getCreatedBy();
        try {
            chargeForDeployment(owner, project, triggerType.name());
        } catch (com.deployforge.common.error.Exceptions.InsufficientCreditsException e) {
            log.warn(
                    "auto_deploy_skipped_insufficient_credits project={} owner={}",
                    project.getId(),
                    owner);
            return null;
        }

        Deployment deployment;
        try {
            deployment =
                    persistQueuedDeployment(
                            project, environment, branch, triggerType, owner, null, commitSha);
            if (commitMessage != null || commitAuthor != null) {
                stateService.recordCommit(deployment.getId(), commitSha, commitMessage, commitAuthor);
            }
            routeAfterPersist(deployment, project, environment, null, ActivityAction.AUTO_DEPLOY_TRIGGERED);
        } catch (RuntimeException e) {
            refundDeployment(owner, project, triggerType.name());
            throw e;
        }
        return deployment;
    }

    public DeploymentResponse redeploy(UUID deploymentId, UUID userId) {
        Deployment source = require(deploymentId);
        Project project = accessGuard.require(source.getProjectId(), userId, Permission.DEPLOY);
        deployAllowlistGuard.requireCanDeploy(userId);
        rateLimitService.checkPerMinute(
                "deployment", userId.toString(), properties.rateLimit().deploymentPerMinute());
        quotaGuard.requireCanDeploy(project.getWorkspaceId());
        requireDeployable(project);

        Environment environment = requireEnvironment(source.getEnvironmentId());
        chargeForDeployment(userId, project, "REDEPLOY");
        Deployment deployment;
        try {
            deployment =
                    persistQueuedDeployment(
                            project,
                            environment,
                            source.getBranch(),
                            DeploymentTriggerType.REDEPLOY,
                            userId,
                            source.getId(),
                            source.getCommitSha());
            routeAfterPersist(deployment, project, environment, userId, ActivityAction.DEPLOYMENT_CREATED);
        } catch (RuntimeException e) {
            refundDeployment(userId, project, "REDEPLOY");
            throw e;
        }
        return get(deployment.getId(), userId);
    }

    /**
     * Rolls back to a previous successful deployment.
     *
     * <p>History is never rewritten: this creates a <em>new</em> deployment with
     * {@code triggerType=ROLLBACK} that reuses the target's already built image, so the rollback is fast
     * and byte-identical to what was previously running.
     */
    public DeploymentResponse rollback(UUID targetDeploymentId, UUID userId) {
        Deployment target = require(targetDeploymentId);
        Project project = accessGuard.require(target.getProjectId(), userId, Permission.ROLLBACK);
        deployAllowlistGuard.requireCanDeploy(userId);
        rateLimitService.checkPerMinute(
                "deployment", userId.toString(), properties.rateLimit().deploymentPerMinute());
        quotaGuard.requireCanDeploy(project.getWorkspaceId());
        requireDeployable(project);

        if (target.getStatus() != DeploymentStatus.READY && target.getStatus() != DeploymentStatus.STOPPED) {
            throw new InvalidStateException(
                    "Only deployments that reached READY can be rolled back to. Deployment #"
                            + target.getDeploymentNumber()
                            + " is "
                            + target.getStatus()
                            + ".");
        }
        if (!target.hasReusableImage()) {
            throw new InvalidStateException(
                    ErrorCode.ROLLBACK_NOT_POSSIBLE,
                    "Deployment #"
                            + target.getDeploymentNumber()
                            + " has no image on this host any more. Redeploy the commit instead.");
        }
        if (target.isPromoted()) {
            throw new InvalidStateException(
                    "Deployment #" + target.getDeploymentNumber() + " is already the live deployment.");
        }

        Environment environment = requireEnvironment(target.getEnvironmentId());
        Deployment deployment =
                persistQueuedDeployment(
                        project,
                        environment,
                        target.getBranch(),
                        DeploymentTriggerType.ROLLBACK,
                        userId,
                        target.getId(),
                        target.getCommitSha());

        // Reuse the target's snapshot verbatim - a rollback must not silently pick up new settings.
        copySnapshot(target, deployment.getId());
        stateService.recordCommit(
                deployment.getId(), target.getCommitSha(), target.getCommitMessage(), target.getCommitAuthor());

        routeAfterPersist(deployment, project, environment, userId, ActivityAction.DEPLOYMENT_ROLLED_BACK);
        log.info(
                "rollback_created deployment={} target={} project={}",
                deployment.getId(),
                target.getId(),
                project.getId());
        return get(deployment.getId(), userId);
    }

    public void cancel(UUID deploymentId, UUID userId) {
        Deployment deployment = require(deploymentId);
        accessGuard.require(deployment.getProjectId(), userId, Permission.CANCEL_DEPLOYMENT);

        if (!deployment.getStatus().isCancellable()) {
            throw new InvalidStateException(
                    "Deployment #"
                            + deployment.getDeploymentNumber()
                            + " is "
                            + deployment.getStatus()
                            + " and can no longer be cancelled.");
        }
        // Both flags: Redis is what the running pipeline polls, the column is what the API reports.
        queue.requestCancellation(deploymentId);
        stateService.requestCancellation(deploymentId);
        log.info("deployment_cancellation_requested deployment={} by={}", deploymentId, userId);
    }

    /**
     * Approves a deployment that is held awaiting approval: it moves to QUEUED and is enqueued to run
     * now. The approver must hold {@code APPROVE_DEPLOYMENT} (ADMIN/OWNER), which the requester
     * (a DEVELOPER) does not - so a deploy cannot be self-approved by a developer.
     */
    public DeploymentResponse approve(UUID deploymentId, UUID userId) {
        Deployment deployment = require(deploymentId);
        Project project = accessGuard.require(deployment.getProjectId(), userId, Permission.APPROVE_DEPLOYMENT);
        requirePendingApproval(deployment);

        stateService.transition(deploymentId, DeploymentStatus.QUEUED);
        queue.enqueue(deploymentId);
        activityService.record(
                project.getWorkspaceId(),
                project.getId(),
                userId,
                userRepository.findById(userId).map(User::displayName).orElse("unknown"),
                ActivityAction.DEPLOYMENT_APPROVED,
                "DEPLOYMENT",
                deploymentId.toString(),
                Map.of("deploymentNumber", deployment.getDeploymentNumber()));
        log.info("deployment_approved deployment={} by={}", deploymentId, userId);
        return get(deploymentId, userId);
    }

    /**
     * Rejects a held deployment: it moves to CANCELLED and the credits spent at creation are refunded
     * to whoever paid, so a rejected deploy costs nothing.
     */
    public DeploymentResponse reject(UUID deploymentId, UUID userId) {
        Deployment deployment = require(deploymentId);
        Project project = accessGuard.require(deployment.getProjectId(), userId, Permission.APPROVE_DEPLOYMENT);
        requirePendingApproval(deployment);

        stateService.transition(deploymentId, DeploymentStatus.CANCELLED);
        if (deployment.getCreatedBy() != null) {
            refundDeployment(deployment.getCreatedBy(), project, "REJECTED");
        }
        activityService.record(
                project.getWorkspaceId(),
                project.getId(),
                userId,
                userRepository.findById(userId).map(User::displayName).orElse("unknown"),
                ActivityAction.DEPLOYMENT_REJECTED,
                "DEPLOYMENT",
                deploymentId.toString(),
                Map.of("deploymentNumber", deployment.getDeploymentNumber()));
        log.info("deployment_rejected deployment={} by={}", deploymentId, userId);
        return get(deploymentId, userId);
    }

    private void requirePendingApproval(Deployment deployment) {
        if (deployment.getStatus() != DeploymentStatus.PENDING_APPROVAL) {
            throw new InvalidStateException(
                    "Deployment #"
                            + deployment.getDeploymentNumber()
                            + " is "
                            + deployment.getStatus()
                            + ", not awaiting approval.");
        }
    }

    // ------------------------------------------------------------------ reads

    @Transactional(readOnly = true)
    public PageResponse<DeploymentSummaryResponse> list(
            UUID projectId, UUID userId, UUID environmentId, int page, int size) {
        accessGuard.requireVisible(projectId, userId);
        PageRequest pageRequest = PageRequest.of(page, size);
        Page<Deployment> deployments =
                environmentId == null
                        ? deploymentRepository.findByProjectIdOrderByDeploymentNumberDesc(projectId, pageRequest)
                        : deploymentRepository.findByProjectIdAndEnvironmentIdOrderByDeploymentNumberDesc(
                                projectId, environmentId, pageRequest);

        Map<UUID, String> environmentNames = environmentNames(projectId);
        return PageResponse.from(
                deployments,
                deployment ->
                        mapper.toSummary(
                                deployment, environmentNames.get(deployment.getEnvironmentId())));
    }

    @Transactional(readOnly = true)
    public DeploymentResponse get(UUID deploymentId, UUID userId) {
        Deployment deployment = require(deploymentId);
        Project project = accessGuard.requireVisible(deployment.getProjectId(), userId);
        String environmentName =
                environmentRepository
                        .findById(deployment.getEnvironmentId())
                        .map(Environment::getName)
                        .orElse(null);
        User createdBy =
                deployment.getCreatedBy() == null
                        ? null
                        : userRepository.findById(deployment.getCreatedBy()).orElse(null);
        List<DeploymentStep> steps =
                stepRepository.findByDeploymentIdOrderBySequenceNumberAsc(deploymentId);

        String commitUrl =
                deployment.getCommitSha() == null
                        ? null
                        : project.getRepositoryUrl() + "/commit/" + deployment.getCommitSha();

        return mapper.toResponse(deployment, project, environmentName, createdBy, steps, commitUrl);
    }

    @Transactional(readOnly = true)
    public List<StepResponse> steps(UUID deploymentId, UUID userId) {
        Deployment deployment = require(deploymentId);
        accessGuard.requireVisible(deployment.getProjectId(), userId);
        return stepRepository.findByDeploymentIdOrderBySequenceNumberAsc(deploymentId).stream()
                .map(mapper::toStepResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<RollbackCandidate> rollbackCandidates(UUID deploymentId, UUID userId) {
        Deployment deployment = require(deploymentId);
        accessGuard.requireVisible(deployment.getProjectId(), userId);
        return deploymentRepository
                .findRollbackCandidates(
                        deployment.getEnvironmentId(),
                        deployment.getId(),
                        PageRequest.of(0, MAX_ROLLBACK_CANDIDATES))
                .stream()
                .map(
                        candidate ->
                                new RollbackCandidate(
                                        candidate.getId(),
                                        candidate.getDeploymentNumber(),
                                        candidate.getCommitSha(),
                                        candidate.shortCommitSha(),
                                        candidate.getCommitMessage(),
                                        candidate.getCreatedAt(),
                                        candidate.hasReusableImage()))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<Deployment> currentDeployment(UUID environmentId) {
        return deploymentRepository.findFirstByEnvironmentIdAndPromotedTrueOrderByDeploymentNumberDesc(
                environmentId);
    }

    @Transactional(readOnly = true)
    public Deployment require(UUID deploymentId) {
        return deploymentRepository
                .findById(deploymentId)
                .orElseThrow(() -> NotFoundException.of("Deployment", deploymentId));
    }

    public QueueStatusResponse queueStatus() {
        return new QueueStatusResponse(queue.depth(), properties.deployment().workerConcurrency());
    }

    // ------------------------------------------------------------------ internals

    /**
     * Persists a {@code QUEUED} deployment, snapshotting the project's current build configuration.
     *
     * <p>The deployment number is allocated with a retry loop: the unique constraint on
     * {@code (project_id, deployment_number)} is the real guard, so two concurrent deploys can never end
     * up as the same "#42".
     */
    @Transactional
    public Deployment persistQueuedDeployment(
            Project project,
            Environment environment,
            String branch,
            DeploymentTriggerType triggerType,
            UUID createdBy,
            UUID sourceDeploymentId,
            String commitSha) {

        DataIntegrityViolationException lastFailure = null;
        for (int attempt = 1; attempt <= NUMBER_ALLOCATION_ATTEMPTS; attempt++) {
            int number = deploymentRepository.findMaxDeploymentNumber(project.getId()) + 1;
            Deployment deployment =
                    new Deployment(
                            project.getId(),
                            environment.getId(),
                            number,
                            branch,
                            triggerType,
                            createdBy);
            deployment.setSourceDeploymentId(sourceDeploymentId);
            deployment.setCommitSha(commitSha);
            applySnapshot(project, deployment);
            try {
                return deploymentRepository.saveAndFlush(deployment);
            } catch (DataIntegrityViolationException e) {
                lastFailure = e;
                log.debug(
                        "deployment_number_collision project={} number={} attempt={}",
                        project.getId(),
                        number,
                        attempt);
            }
        }
        log.error(
                "deployment_number_allocation_exhausted project={} reason={}",
                project.getId(),
                lastFailure == null ? "unknown" : lastFailure.getMostSpecificCause().getMessage());
        throw new BadRequestException(
                "Could not allocate a deployment number after "
                        + NUMBER_ALLOCATION_ATTEMPTS
                        + " attempts because other deployments were created at the same time. Try again in a moment.");
    }

    private void applySnapshot(Project project, Deployment deployment) {
        deployment.setFramework(project.getFramework());
        deployment.setRuntime(project.getRuntime());
        deployment.setRootDirectory(project.getRootDirectory());
        deployment.setInstallCommand(project.getInstallCommand());
        deployment.setBuildCommand(project.getBuildCommand());
        deployment.setStartCommand(project.getStartCommand());
        deployment.setDockerfilePath(project.getDockerfilePath());
        deployment.setContainerPort(project.getContainerPort());
    }

    /**
     * Copies a build snapshot onto an existing deployment.
     *
     * <p>Loads, mutates and saves explicitly rather than relying on dirty checking, because this is
     * called from a non transactional path and an unflushed change would be silently lost.
     */
    public void copySnapshot(Deployment source, UUID targetId) {
        Deployment managed = require(targetId);
        managed.setFramework(source.getFramework());
        managed.setRuntime(source.getRuntime());
        managed.setRootDirectory(source.getRootDirectory());
        managed.setInstallCommand(source.getInstallCommand());
        managed.setBuildCommand(source.getBuildCommand());
        managed.setStartCommand(source.getStartCommand());
        managed.setDockerfilePath(source.getDockerfilePath());
        managed.setContainerPort(source.getContainerPort());
        deploymentRepository.save(managed);
    }

    /**
     * After a deployment row is persisted, either enqueue it to run now, or - if its environment
     * requires approval - hold it in PENDING_APPROVAL for an authorized user to approve or reject.
     * Centralises the decision so every deploy path (manual, redeploy, rollback, webhook) behaves the
     * same.
     */
    private void routeAfterPersist(
            Deployment deployment,
            Project project,
            Environment environment,
            UUID actorId,
            ActivityAction enqueuedAction) {
        if (environment.isRequiresApproval()) {
            holdForApproval(deployment, project, actorId);
        } else {
            enqueue(deployment, project, actorId, enqueuedAction);
        }
    }

    /** Moves a just-created deployment into PENDING_APPROVAL and records the request on the timeline. */
    private void holdForApproval(Deployment deployment, Project project, UUID actorId) {
        stateService.transition(deployment.getId(), DeploymentStatus.PENDING_APPROVAL);
        activityService.record(
                project.getWorkspaceId(),
                project.getId(),
                actorId,
                actorId == null
                        ? "GitHub"
                        : userRepository.findById(actorId).map(User::displayName).orElse("unknown"),
                ActivityAction.DEPLOYMENT_APPROVAL_REQUESTED,
                "DEPLOYMENT",
                deployment.getId().toString(),
                Map.of(
                        "deploymentNumber", deployment.getDeploymentNumber(),
                        "branch", deployment.getBranch(),
                        "trigger", deployment.getTriggerType().name()));
        log.info(
                "deployment_held_for_approval deployment={} project={} number={}",
                deployment.getId(),
                project.getId(),
                deployment.getDeploymentNumber());
    }

    private void enqueue(
            Deployment deployment, Project project, UUID actorId, ActivityAction action) {
        queue.enqueue(deployment.getId());
        activityService.record(
                project.getWorkspaceId(),
                project.getId(),
                actorId,
                actorId == null
                        ? "GitHub"
                        : userRepository.findById(actorId).map(User::displayName).orElse("unknown"),
                action,
                "DEPLOYMENT",
                deployment.getId().toString(),
                Map.of(
                        "deploymentNumber", deployment.getDeploymentNumber(),
                        "branch", deployment.getBranch(),
                        "trigger", deployment.getTriggerType().name()));
        log.info(
                "deployment_queued deployment={} project={} number={} trigger={}",
                deployment.getId(),
                project.getId(),
                deployment.getDeploymentNumber(),
                deployment.getTriggerType());
    }

    /**
     * Charges the deployer's wallet before any deployment row is written, so an account without
     * enough credits is turned away cleanly with nothing persisted.
     */
    private void chargeForDeployment(UUID userId, Project project, String trigger) {
        creditService.spend(
                userId,
                properties.credits().deploymentCost(),
                CreditTransactionReason.DEPLOYMENT_SPEND,
                Map.of("projectId", project.getId().toString(), "trigger", trigger));
    }

    /** Returns the charge when a deployment could not be queued after the wallet was debited. */
    private void refundDeployment(UUID userId, Project project, String trigger) {
        creditService.grant(
                userId,
                properties.credits().deploymentCost(),
                CreditTransactionReason.REFUND,
                Map.of("projectId", project.getId().toString(), "trigger", trigger));
    }

    private void requireDeployable(Project project) {
        if (project.getStatus() == ProjectStatus.ARCHIVED) {
            throw new InvalidStateException("Archived projects cannot be deployed. Reactivate it first.");
        }
        if (project.getStatus() == ProjectStatus.PAUSED) {
            throw new InvalidStateException(
                    "This project is paused. Resume it in project settings before deploying.");
        }
        if (project.getFramework() == null) {
            throw new BadRequestException(
                    "This project has no framework configured yet. Open project settings and choose one.");
        }
        if (project.getContainerPort() == null) {
            throw new BadRequestException(
                    "This project has no port configured. Set the port your application listens on.");
        }
    }

    private Environment resolveEnvironment(Project project, UUID environmentId) {
        if (environmentId != null) {
            Environment environment = requireEnvironment(environmentId);
            if (!environment.getProjectId().equals(project.getId())) {
                throw new BadRequestException("That environment belongs to a different project");
            }
            return environment;
        }
        return environmentRepository
                .findFirstByProjectIdAndType(project.getId(), EnvironmentType.PRODUCTION)
                .or(
                        () ->
                                environmentRepository
                                        .findByProjectIdOrderByTypeAscNameAsc(project.getId())
                                        .stream()
                                        .findFirst())
                .orElseThrow(
                        () ->
                                new BadRequestException(
                                        "This project has no environment to deploy to. Create one first."));
    }

    private Environment requireEnvironment(UUID environmentId) {
        return environmentRepository
                .findById(environmentId)
                .orElseThrow(() -> NotFoundException.of("Environment", environmentId));
    }

    private Map<UUID, String> environmentNames(UUID projectId) {
        Map<UUID, String> names = new HashMap<>();
        environmentRepository
                .findByProjectIdOrderByTypeAscNameAsc(projectId)
                .forEach(environment -> names.put(environment.getId(), environment.getName()));
        return names;
    }

    /** Exposed for the monitoring and AI modules, which need the promoted deployment of a project. */
    @Transactional(readOnly = true)
    public Optional<Deployment> latestDeployment(UUID projectId) {
        return deploymentRepository.findFirstByProjectIdOrderByDeploymentNumberDesc(projectId);
    }

    @Transactional(readOnly = true)
    public List<Deployment> liveDeployments(UUID projectId) {
        return promotionService.liveDeployments(projectId);
    }
}
