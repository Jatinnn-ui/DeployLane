package com.deployforge.project.upload;

import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.common.util.SafePaths;
import com.deployforge.config.DeployForgeProperties;
import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Stores uploaded project archives and extracts them safely.
 *
 * <p>Archives are durable (kept under the deployment root, keyed by project) so the async deployment
 * worker can read them long after the upload request finished. Extraction is defended against the
 * classic archive attacks: path traversal (zip-slip) via {@link SafePaths#resolveInside}, zip bombs
 * via total-size and entry-count caps, and absolute/parent paths are rejected outright.
 */
@Service
public class ArchiveStorageService {

    private static final Logger log = LoggerFactory.getLogger(ArchiveStorageService.class);
    private static final String UPLOADS_DIR = "uploads";
    private static final String ARCHIVE_NAME = "source.zip";

    private final DeployForgeProperties properties;

    public ArchiveStorageService(DeployForgeProperties properties) {
        this.properties = properties;
    }

    /**
     * Persists an uploaded zip for a project and returns its path relative to the deployment root
     * (what gets stored on the Project so the worker can find it later).
     */
    public String store(UUID projectId, MultipartFile file) {
        long max = properties.upload().maxArchiveBytes();
        if (file.isEmpty()) {
            throw new BadRequestException("The uploaded file is empty.");
        }
        if (file.getSize() > max) {
            throw new BadRequestException(
                    "The archive is too large (" + humanize(file.getSize()) + "). Limit is " + humanize(max) + ".");
        }
        Path archive = archivePath(projectId);
        try {
            SafePaths.createDirectories(archive.getParent());
            file.transferTo(archive.toFile());
        } catch (IOException e) {
            log.error("archive_store_failed project={} reason={}", projectId, e.getMessage());
            throw new BadRequestException("The upload could not be saved. Try again.");
        }
        return relativePath(projectId);
    }

    /**
     * Extracts a stored archive into {@code destination}. Caller provides the already-created,
     * isolated destination directory (the deployment's {@code source} dir).
     */
    public void extractInto(String relativeArchivePath, Path destination) {
        Path archive = resolveFromRelative(relativeArchivePath);
        if (!Files.isRegularFile(archive)) {
            throw new BadRequestException(
                    "The uploaded source for this project is no longer available. Re-upload and deploy again.");
        }
        long maxTotal = properties.upload().maxExtractedBytes();
        int maxEntries = properties.upload().maxEntries();

        long totalBytes = 0;
        int entries = 0;
        byte[] buffer = new byte[8192];

        try (ZipInputStream zip =
                new ZipInputStream(new BufferedInputStream(Files.newInputStream(archive)))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (++entries > maxEntries) {
                    throw new BadRequestException("The archive has too many files (limit " + maxEntries + ").");
                }
                String name = entry.getName();
                if (name.startsWith("/") || name.contains("..")) {
                    // SafePaths would also catch this, but reject early with a clear reason.
                    throw new BadRequestException("The archive contains an unsafe path: " + name);
                }
                // resolveInside guarantees the target stays within destination (zip-slip guard).
                Path target = SafePaths.resolveInside(destination, name);
                if (entry.isDirectory()) {
                    Files.createDirectories(target);
                    continue;
                }
                Files.createDirectories(target.getParent());
                totalBytes += copyEntry(zip, target, buffer, maxTotal - totalBytes);
            }
        } catch (BadRequestException e) {
            throw e;
        } catch (IOException e) {
            log.warn("archive_extract_failed archive={} reason={}", relativeArchivePath, e.getMessage());
            throw new BadRequestException("The uploaded archive could not be read. Make sure it is a valid .zip.");
        }

        if (entries == 0) {
            throw new BadRequestException("The archive is empty.");
        }
    }

    /** Removes a project's stored archive directory. */
    public void deleteFor(UUID projectId) {
        SafePaths.deleteQuietly(archivePath(projectId).getParent());
    }

    private long copyEntry(ZipInputStream zip, Path target, byte[] buffer, long remainingBudget)
            throws IOException {
        long written = 0;
        try (OutputStream out = Files.newOutputStream(target)) {
            int read;
            while ((read = zip.read(buffer)) != -1) {
                written += read;
                if (written > remainingBudget) {
                    throw new BadRequestException(
                            "The archive expands beyond the "
                                    + humanize(properties.upload().maxExtractedBytes())
                                    + " uncompressed limit.");
                }
                out.write(buffer, 0, read);
            }
        }
        return written;
    }

    private Path uploadsRoot() {
        Path root = Path.of(properties.deployment().rootPath()).toAbsolutePath().normalize();
        return SafePaths.resolveInside(root, UPLOADS_DIR);
    }

    private Path archivePath(UUID projectId) {
        return SafePaths.resolveInside(uploadsRoot(), projectId + "/" + ARCHIVE_NAME);
    }

    private String relativePath(UUID projectId) {
        return UPLOADS_DIR + "/" + projectId + "/" + ARCHIVE_NAME;
    }

    private Path resolveFromRelative(String relative) {
        Path root = Path.of(properties.deployment().rootPath()).toAbsolutePath().normalize();
        return SafePaths.resolveInside(root, relative);
    }

    private static String humanize(long bytes) {
        if (bytes >= 1024 * 1024) {
            return (bytes / (1024 * 1024)) + " MB";
        }
        if (bytes >= 1024) {
            return (bytes / 1024) + " KB";
        }
        return bytes + " B";
    }

    /** Extracts an archive straight from an uploaded file into a directory, for import-time detection. */
    public void extractMultipartInto(MultipartFile file, Path destination) {
        long maxTotal = properties.upload().maxExtractedBytes();
        int maxEntries = properties.upload().maxEntries();
        long totalBytes = 0;
        int entries = 0;
        byte[] buffer = new byte[8192];

        try (ZipInputStream zip =
                new ZipInputStream(new BufferedInputStream(file.getInputStream()))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (++entries > maxEntries) {
                    throw new BadRequestException("The archive has too many files (limit " + maxEntries + ").");
                }
                String name = entry.getName();
                if (name.startsWith("/") || name.contains("..")) {
                    throw new BadRequestException("The archive contains an unsafe path: " + name);
                }
                Path target = SafePaths.resolveInside(destination, name);
                if (entry.isDirectory()) {
                    Files.createDirectories(target);
                    continue;
                }
                Files.createDirectories(target.getParent());
                totalBytes += copyEntry(zip, target, buffer, maxTotal - totalBytes);
            }
        } catch (BadRequestException e) {
            throw e;
        } catch (IOException e) {
            throw new BadRequestException("The uploaded archive could not be read. Make sure it is a valid .zip.");
        }
        if (entries == 0) {
            throw new BadRequestException("The archive is empty.");
        }
    }
}
