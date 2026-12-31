package com.deployforge.subscription;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import com.deployforge.common.error.Exceptions.PlanLimitReachedException;
import com.deployforge.config.DeployForgeProperties;
import com.deployforge.deployment.DeploymentRepository;
import com.deployforge.environment.EnvironmentRepository;
import com.deployforge.project.ProjectRepository;
import com.deployforge.user.User;
import com.deployforge.user.UserRepository;
import com.deployforge.workspace.Workspace;
import com.deployforge.workspace.WorkspaceMemberRepository;
import com.deployforge.workspace.WorkspaceRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

/** Unit tests for the per-plan project limit. */
class ProjectQuotaGuardTest {

    private ProjectRepository projectRepository;
    private WorkspaceRepository workspaceRepository;
    private UserRepository userRepository;
    private ProjectQuotaGuard guard;

    private final UUID workspaceId = UUID.randomUUID();
    private final UUID ownerId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        projectRepository = Mockito.mock(ProjectRepository.class);
        workspaceRepository = Mockito.mock(WorkspaceRepository.class);
        userRepository = Mockito.mock(UserRepository.class);

        DeployForgeProperties.Plans plans = new DeployForgeProperties.Plans(4, 3, 3, 1);
        DeployForgeProperties properties = Mockito.mock(DeployForgeProperties.class);
        when(properties.plans()).thenReturn(plans);

        Workspace workspace = Mockito.mock(Workspace.class);
        when(workspace.getOwnerId()).thenReturn(ownerId);
        when(workspaceRepository.findById(workspaceId)).thenReturn(Optional.of(workspace));

        User owner = User.withoutGithub("Owner", "o@example.com", null);
        owner.setPlan(Plan.FREE);
        when(userRepository.findById(ownerId)).thenReturn(Optional.of(owner));

        EnvironmentRepository environmentRepository = Mockito.mock(EnvironmentRepository.class);
        WorkspaceMemberRepository workspaceMemberRepository =
                Mockito.mock(WorkspaceMemberRepository.class);
        DeploymentRepository deploymentRepository = Mockito.mock(DeploymentRepository.class);

        guard =
                new ProjectQuotaGuard(
                        properties,
                        projectRepository,
                        workspaceRepository,
                        userRepository,
                        environmentRepository,
                        workspaceMemberRepository,
                        deploymentRepository);
    }

    @Test
    @DisplayName("under the free limit, creating a project is allowed")
    void underLimitAllowed() {
        when(projectRepository.countByWorkspaceId(workspaceId)).thenReturn(3L);

        assertThatCode(() -> guard.requireCanCreateProject(workspaceId)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("at the free limit, creating another project is blocked")
    void atLimitBlocked() {
        when(projectRepository.countByWorkspaceId(workspaceId)).thenReturn(4L);

        assertThatThrownBy(() -> guard.requireCanCreateProject(workspaceId))
                .isInstanceOf(PlanLimitReachedException.class);
    }
}
