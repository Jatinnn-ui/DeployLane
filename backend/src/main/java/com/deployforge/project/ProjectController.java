package com.deployforge.project;

import com.deployforge.common.api.PageResponse;
import com.deployforge.project.dto.ProjectDtos.ImportProjectRequest;
import com.deployforge.project.dto.ProjectDtos.ProjectResponse;
import com.deployforge.project.dto.ProjectDtos.ProjectSummaryResponse;
import com.deployforge.project.dto.ProjectDtos.UpdateProjectRequest;
import com.deployforge.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/projects")
@Validated
@Tag(name = "Projects", description = "Import and configure deployable applications")
public class ProjectController {

    private final ProjectService projectService;
    private final ProjectImportService importService;
    private final ProjectUploadImportService uploadImportService;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    public ProjectController(
            ProjectService projectService,
            ProjectImportService importService,
            ProjectUploadImportService uploadImportService,
            com.fasterxml.jackson.databind.ObjectMapper objectMapper) {
        this.projectService = projectService;
        this.importService = importService;
        this.uploadImportService = uploadImportService;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    @Operation(
            summary = "List projects",
            description =
                    "Scoped to one workspace when workspaceId is supplied, otherwise every project the caller "
                            + "can see. Each item carries a snapshot of its latest deployment.")
    public PageResponse<ProjectSummaryResponse> list(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(name = "workspaceId", required = false) UUID workspaceId,
            @RequestParam(name = "page", defaultValue = "0") @Min(0) int page,
            @RequestParam(name = "size", defaultValue = "20") @Min(1) @Max(100) int size) {
        return projectService.list(user.userId(), workspaceId, page, size);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(
            summary = "Import a GitHub repository",
            description =
                    "Verifies repository and branch access, detects the framework, creates the project and its "
                            + "production environment, and optionally seeds environment variables.")
    public ProjectResponse importProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody ImportProjectRequest request) {
        return importService.importProject(user.userId(), request);
    }

    @PostMapping(path = "/upload", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(
            summary = "Deploy from an uploaded archive",
            description =
                    "Upload a .zip of your project (no GitHub needed). DeployLane extracts it, detects the "
                            + "framework, and creates the project with a production environment.")
    public ProjectResponse uploadProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam("file") org.springframework.web.multipart.MultipartFile file,
            @RequestParam(name = "name", required = false) String name,
            @RequestParam(name = "workspaceId", required = false) UUID workspaceId,
            @RequestParam(name = "framework", required = false) String framework,
            @RequestParam(name = "rootDirectory", required = false) String rootDirectory,
            @RequestParam(name = "environmentVariables", required = false) String environmentVariablesJson) {

        com.deployforge.detection.Framework fw = parseFramework(framework);
        java.util.List<com.deployforge.project.dto.ProjectDtos.InitialVariable> variables =
                parseVariables(environmentVariablesJson);
        return uploadImportService.importFromUpload(
                user.userId(), workspaceId, name, fw, rootDirectory, file, variables);
    }

    private com.deployforge.detection.Framework parseFramework(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return com.deployforge.detection.Framework.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null; // unknown framework name - let detection decide
        }
    }

    private java.util.List<com.deployforge.project.dto.ProjectDtos.InitialVariable> parseVariables(
            String json) {
        if (json == null || json.isBlank()) {
            return java.util.List.of();
        }
        try {
            return objectMapper.readValue(
                    json,
                    new com.fasterxml.jackson.core.type.TypeReference<
                            java.util.List<com.deployforge.project.dto.ProjectDtos.InitialVariable>>() {});
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new com.deployforge.common.error.Exceptions.BadRequestException(
                    "Environment variables were not valid JSON.");
        }
    }

    @GetMapping("/{projectId}")
    public ProjectResponse get(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID projectId) {
        return projectService.get(projectId, user.userId());
    }

    @PatchMapping("/{projectId}")
    @Operation(summary = "Update project settings", description = "Requires ADMIN or OWNER")
    public ProjectResponse update(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID projectId,
            @Valid @RequestBody UpdateProjectRequest request) {
        return projectService.update(projectId, user.userId(), request);
    }

    @DeleteMapping("/{projectId}")
    @Operation(
            summary = "Delete a project",
            description =
                    "Stops and removes every container, image and build directory owned by the project before "
                            + "deleting its data. Irreversible.")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID projectId) {
        projectService.delete(projectId, user.userId());
        return ResponseEntity.noContent().build();
    }
}
