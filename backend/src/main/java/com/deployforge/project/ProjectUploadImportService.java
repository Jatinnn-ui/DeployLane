package com.deployforge.project;

import com.deployforge.activity.ActivityAction;
import com.deployforge.activity.ActivityService;
import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.common.error.Exceptions.ConflictException;
import com.deployforge.common.util.SafePaths;
import com.deployforge.common.util.Slugs;
import com.deployforge.common.util.Validators;
import com.deployforge.detection.FileSystemSourceInspector;
import com.deployforge.detection.Framework;
import com.deployforge.detection.FrameworkDetectionResult;
import com.deployforge.detection.FrameworkDetectionService;
import com.deployforge.detection.RuntimeType;
import com.deployforge.project.dto.ProjectDtos.InitialVariable;
import com.deployforge.project.dto.ProjectDtos.ProjectResponse;
import com.deployforge.project.upload.ArchiveStorageService;
import com.deployforge.workspace.AuthorizationService;
import com.deployforge.workspace.Permission;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

/**
 * Creates a project from an uploaded archive instead of a GitHub repository.
 *
 * <p>Mirrors {@link ProjectImportService} but the source is a zip the user uploaded: it is extracted
 * to a temporary directory for framework detection, then stored durably so the deployment worker can
 * unpack it when the project is deployed. All the same guards apply - workspace role, deploy
 * allowlist and project quota.
 */
@Service
public class ProjectUploadImportService {

    private static final Logger log = LoggerFactory.getLogger(ProjectUploadImportService.class);

    private final ProjectService projectService;
    private final ProjectRepository projectRepository;
    private final FrameworkDetectionService detectionService;
    private final ArchiveStorageService archiveStorageService;
    private final AuthorizationService authorization;
    private final com.deployforge.workspace.WorkspaceRepository workspaceRepository;
    private final ActivityService activityService;
    private final com.deployforge.auth.DeployAllowlistGuard deployAllowlistGuard;
    private final com.deployforge.subscription.ProjectQuotaGuard projectQuotaGuard;
    private final com.deployforge.config.DeployForgeProperties properties;

    public ProjectUploadImportService(
            ProjectService projectService,
            ProjectRepository projectRepository,
            FrameworkDetectionService detectionService,
            ArchiveStorageService archiveStorageService,
            AuthorizationService authorization,
            com.deployforge.workspace.WorkspaceRepository workspaceRepository,
            ActivityService activityService,
            com.deployforge.auth.DeployAllowlistGuard deployAllowlistGuard,
            com.deployforge.subscription.ProjectQuotaGuard projectQuotaGuard,
            com.deployforge.config.DeployForgeProperties properties) {
        this.projectService = projectService;
        this.projectRepository = projectRepository;
        this.detectionService = detectionService;
        this.archiveStorageService = archiveStorageService;
        this.authorization = authorization;
        this.workspaceRepository = workspaceRepository;
        this.activityService = activityService;
        this.deployAllowlistGuard = deployAllowlistGuard;
        this.projectQuotaGuard = projectQuotaGuard;
        this.properties = properties;
    }

    public ProjectResponse importFromUpload(
            UUID userId,
            UUID workspaceIdOrNull,
            String name,
            Framework requestedFramework,
            String rootDirectoryRaw,
            MultipartFile file,
            List<InitialVariable> variables) {

        UUID workspaceId = resolveWorkspace(userId, workspaceIdOrNull);
        authorization.require(workspaceId, userId, Permission.MANAGE_PROJECT);
        deployAllowlistGuard.requireCanDeploy(userId);
        projectQuotaGuard.requireCanCreateProject(workspaceId);

        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Upload a .zip of your project to deploy.");
        }

        String requestedRoot = Validators.normalizeRelativePath(rootDirectoryRaw, "Root directory");

        // Extract to a temp dir purely to detect the framework; the durable copy is stored later.
        Path tempDir = createTempDir();
        FrameworkDetectionResult detection;
        String effectiveRoot;
        try {
            archiveStorageService.extractMultipartInto(file, tempDir);
            effectiveRoot = UploadRoot.resolve(tempDir, requestedRoot);
            detection =
                    detectionService.detect(new FileSystemSourceInspector(tempDir), effectiveRoot);
        } finally {
            SafePaths.deleteQuietly(tempDir);
        }

        Framework framework = requestedFramework != null ? requestedFramework : detection.framework();
        if (framework == Framework.UNKNOWN) {
            throw new BadRequestException(
                    "DeployLane could not work out how to build this project. Make sure your zip contains the "
                            + "project files (a package.json, index.html, requirements.txt, pom.xml or a Dockerfile) "
                            + "- check the Root directory or upload the complete project.");
        }

        String rootDirectory = effectiveRoot;

        String projectName = StringUtils.hasText(name) ? name.trim() : "uploaded-app";
        String slug = uniqueSlug(workspaceId, Slugs.slugify(projectName));

        Project project = Project.upload(workspaceId, projectName, slug, userId);
        applyDetectedConfiguration(project, framework, detection, rootDirectory);

        Project saved = projectService.persistImport(project, "upload", false, variables);

        // Store the archive under the project id so the worker can unpack it on every deploy.
        String archivePath = archiveStorageService.store(saved.getId(), file);
        saved.setUploadArchivePath(archivePath);
        projectRepository.save(saved);

        log.info(
                "project_uploaded project={} framework={} confidence={}",
                saved.getId(),
                framework,
                detection.confidence());

        activityService.record(
                workspaceId,
                saved.getId(),
                userId,
                projectService.actorName(userId),
                ActivityAction.PROJECT_IMPORTED,
                "PROJECT",
                saved.getId().toString(),
                Map.of("source", "upload", "framework", framework.name()));

        return projectService.get(saved.getId(), userId);
    }

    private void applyDetectedConfiguration(
            Project project, Framework framework, FrameworkDetectionResult detection, String rootDirectory) {
        project.setFramework(framework);
        project.setRuntime(
                framework == detection.framework() && detection.runtime() != RuntimeType.UNKNOWN
                        ? detection.runtime()
                        : framework.runtime());
        project.setRootDirectory(rootDirectory);
        project.setInstallCommand(
                Validators.requireCommand(detection.installCommand(), "Install command"));
        project.setBuildCommand(Validators.requireCommand(detection.buildCommand(), "Build command"));
        project.setStartCommand(Validators.requireCommand(detection.startCommand(), "Start command"));
        project.setDockerfilePath(
                Validators.normalizeRelativePath(detection.dockerfilePath(), "Dockerfile path"));
        project.setContainerPort(Validators.requirePort(detection.port(), "Port"));
        project.setHealthCheckPath(Validators.requireHealthPath(null));
    }

    private Path createTempDir() {
        try {
            Path base = Path.of(properties.deployment().rootPath()).toAbsolutePath().normalize();
            SafePaths.createDirectories(base);
            return Files.createTempDirectory(base, "detect-");
        } catch (IOException e) {
            throw new BadRequestException("Could not process the upload. Try again.");
        }
    }

    private UUID resolveWorkspace(UUID userId, UUID requested) {
        if (requested != null) {
            return requested;
        }
        return workspaceRepository.findAllForMember(userId).stream()
                .findFirst()
                .map(workspace -> workspace.getId())
                .orElseThrow(
                        () ->
                                new BadRequestException(
                                        "You do not belong to any workspace yet. Create one before deploying."));
    }

    private String uniqueSlug(UUID workspaceId, String base) {
        String slug = Slugs.slugify(base);
        if (slug.isEmpty()) {
            slug = "app";
        }
        if (!projectRepository.existsByWorkspaceIdAndSlug(workspaceId, slug)) {
            return slug;
        }
        for (int attempt = 2; attempt <= 50; attempt++) {
            String candidate = slug + "-" + attempt;
            if (!projectRepository.existsByWorkspaceIdAndSlug(workspaceId, candidate)) {
                return candidate;
            }
        }
        throw new ConflictException("Too many projects already use the slug '" + slug + "'");
    }
}
