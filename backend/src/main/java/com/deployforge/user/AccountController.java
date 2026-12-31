package com.deployforge.user;

import com.deployforge.auth.RefreshTokenService;
import com.deployforge.common.error.Exceptions.NotFoundException;
import com.deployforge.config.DeployForgeProperties;
import com.deployforge.credit.CreditService;
import com.deployforge.credit.dto.CreditDtos.CreditSummaryResponse;
import com.deployforge.credit.dto.CreditDtos.CreditTransactionResponse;
import com.deployforge.deployment.DeploymentRepository;
import com.deployforge.workspace.WorkspaceMemberRepository;
import com.deployforge.github.GitHubService;
import com.deployforge.github.dto.GitHubDtos.GitHubConnectionStatus;
import com.deployforge.project.ProjectRepository;
import com.deployforge.referral.Referral;
import com.deployforge.referral.ReferralCodeService;
import com.deployforge.referral.ReferralService;
import com.deployforge.referral.dto.ReferralDtos.ReferralEntry;
import com.deployforge.referral.dto.ReferralDtos.ReferralSummaryResponse;
import com.deployforge.referral.dto.ReferralDtos.UpdateReferralCodeRequest;
import com.deployforge.security.AuthenticatedUser;
import com.deployforge.subscription.Plan;
import com.deployforge.subscription.ProjectQuotaGuard;
import com.deployforge.subscription.dto.PlanDtos.AccountPlanResponse;
import com.deployforge.workspace.Workspace;
import com.deployforge.workspace.WorkspaceRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The caller's own account. */
@RestController
@RequestMapping("/api/v1/account")
@Tag(name = "Account", description = "The signed in user's profile and GitHub connection")
public class AccountController {

    private static final int RECENT_TRANSACTION_LIMIT = 20;

    private final UserRepository userRepository;
    private final GitHubService githubService;
    private final RefreshTokenService refreshTokenService;
    private final CreditService creditService;
    private final ReferralService referralService;
    private final ReferralCodeService referralCodeService;
    private final ProjectRepository projectRepository;
    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final DeploymentRepository deploymentRepository;
    private final ProjectQuotaGuard projectQuotaGuard;
    private final DeployForgeProperties properties;

    public AccountController(
            UserRepository userRepository,
            GitHubService githubService,
            RefreshTokenService refreshTokenService,
            CreditService creditService,
            ReferralService referralService,
            ReferralCodeService referralCodeService,
            ProjectRepository projectRepository,
            WorkspaceRepository workspaceRepository,
            WorkspaceMemberRepository workspaceMemberRepository,
            DeploymentRepository deploymentRepository,
            ProjectQuotaGuard projectQuotaGuard,
            DeployForgeProperties properties) {
        this.userRepository = userRepository;
        this.githubService = githubService;
        this.refreshTokenService = refreshTokenService;
        this.creditService = creditService;
        this.referralService = referralService;
        this.referralCodeService = referralCodeService;
        this.projectRepository = projectRepository;
        this.workspaceRepository = workspaceRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.deploymentRepository = deploymentRepository;
        this.projectQuotaGuard = projectQuotaGuard;
        this.properties = properties;
    }

    @GetMapping
    public UserResponse profile(@AuthenticationPrincipal AuthenticatedUser user) {
        return userRepository
                .findById(user.userId())
                .map(UserResponse::from)
                .orElseThrow(() -> NotFoundException.of("User", user.userId()));
    }

    @GetMapping("/credits")
    @Operation(
            summary = "The caller's credit balance and recent ledger",
            description = "Balance plus the most recent credit transactions (grants, spends, refunds).")
    public CreditSummaryResponse credits(@AuthenticationPrincipal AuthenticatedUser user) {
        long balance = creditService.getBalance(user.userId());
        var recent =
                creditService.recentTransactions(user.userId(), RECENT_TRANSACTION_LIMIT).stream()
                        .map(CreditTransactionResponse::from)
                        .toList();
        return new CreditSummaryResponse(balance, recent);
    }

    @GetMapping("/plan")
    @Operation(
            summary = "The caller's plan and project usage",
            description = "Current plan, the project limit it allows, and how many are in use.")
    @Transactional(readOnly = true)
    public AccountPlanResponse plan(@AuthenticationPrincipal AuthenticatedUser user) {
        User account =
                userRepository
                        .findById(user.userId())
                        .orElseThrow(() -> NotFoundException.of("User", user.userId()));
        Plan plan = account.getPlan();

        // Usage is reported against the user's personal (first) workspace, which is where the free
        // project limit applies.
        List<Workspace> workspaces = workspaceRepository.findAllForMember(user.userId());
        long projectsUsed = 0;
        int maxProjects = 0;
        long membersUsed = 0;
        int maxMembers = 0;
        long concurrentUsed = 0;
        int maxConcurrent = 0;
        int maxEnvironmentsPerProject = 0;
        if (!workspaces.isEmpty()) {
            UUID primary = workspaces.get(0).getId();
            projectsUsed = projectRepository.countByWorkspaceId(primary);
            maxProjects = projectQuotaGuard.maxProjectsFor(primary);
            membersUsed = workspaceMemberRepository.countByWorkspaceId(primary);
            maxMembers = projectQuotaGuard.maxMembersFor(primary);
            concurrentUsed = deploymentRepository.countActiveByWorkspaceId(primary);
            maxConcurrent = projectQuotaGuard.maxConcurrentDeploymentsFor(primary);
            maxEnvironmentsPerProject = projectQuotaGuard.maxEnvironmentsForWorkspace(primary);
        }
        return new AccountPlanResponse(
                plan.name(),
                plan.displayName(),
                maxProjects,
                projectsUsed,
                maxMembers,
                membersUsed,
                maxConcurrent,
                concurrentUsed,
                maxEnvironmentsPerProject,
                true);
    }

    @GetMapping("/referral")
    @Operation(
            summary = "The caller's referral code, link, history and milestone progress",
            description =
                    "A shareable link; when someone signs up through it and ships their first deploy, both "
                            + "sides receive bonus credits.")
    @Transactional(readOnly = true)
    public ReferralSummaryResponse referral(@AuthenticationPrincipal AuthenticatedUser user) {
        User account =
                userRepository
                        .findById(user.userId())
                        .orElseThrow(() -> NotFoundException.of("User", user.userId()));
        String code = account.getReferralCode();
        String link = properties.frontendUrl() + "/r/" + (code == null ? "" : code);

        List<Referral> history = referralService.history(user.userId());
        long total = history.size();
        long rewarded = history.stream().filter(r -> !r.isPending()).count();
        long pending = total - rewarded;

        DeployForgeProperties.Credits credits = properties.credits();
        long creditsEarned =
                history.stream().mapToLong(Referral::getReferrerCredits).sum();

        int every = credits.referralMilestoneEvery();
        long milestoneProgress = every > 0 ? rewarded % every : 0;
        long nextMilestoneAt = every > 0 ? ((rewarded / every) + 1) * every : 0;

        // Build the history list - resolve referee display info in one batch query.
        List<UUID> refereeIds = history.stream().map(Referral::getRefereeUserId).toList();
        Map<UUID, User> refereesById =
                userRepository.findByIdIn(refereeIds).stream()
                        .collect(Collectors.toMap(User::getId, u -> u));
        List<ReferralEntry> entries =
                history.stream()
                        .map(
                                r -> {
                                    User referee = refereesById.get(r.getRefereeUserId());
                                    return new ReferralEntry(
                                            referee == null ? "A user" : referee.displayName(),
                                            referee == null ? null : referee.getAvatarUrl(),
                                            r.getStatus().name(),
                                            r.getCreatedAt());
                                })
                        .toList();

        return new ReferralSummaryResponse(
                code,
                link,
                total,
                rewarded,
                pending,
                creditsEarned,
                every,
                credits.referralMilestoneBonus(),
                milestoneProgress,
                nextMilestoneAt,
                entries);
    }

    @PatchMapping("/referral")
    @Operation(
            summary = "Choose a custom referral code",
            description = "3-16 characters: letters, numbers and dashes. Must be unique and not reserved.")
    @Transactional
    public ReferralSummaryResponse updateReferralCode(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestBody UpdateReferralCodeRequest request) {
        User account =
                userRepository
                        .findById(user.userId())
                        .orElseThrow(() -> NotFoundException.of("User", user.userId()));
        String normalized = referralCodeService.validateAndNormalize(request.code(), user.userId());
        account.setReferralCode(normalized);
        userRepository.save(account);
        return referral(user);
    }

    @GetMapping("/github")
    public GitHubConnectionStatus github(@AuthenticationPrincipal AuthenticatedUser user) {
        return githubService.connectionStatus(user.userId());
    }

    @DeleteMapping("/github")
    @Transactional
    @Operation(
            summary = "Disconnect GitHub",
            description =
                    "Deletes the stored encrypted token and revokes every session, because without a GitHub grant "
                            + "the account cannot import or deploy anything.")
    public ResponseEntity<Void> disconnectGithub(@AuthenticationPrincipal AuthenticatedUser user) {
        githubService.disconnect(user.userId());
        refreshTokenService.revokeAll(user.userId());
        return ResponseEntity.noContent().build();
    }
}
