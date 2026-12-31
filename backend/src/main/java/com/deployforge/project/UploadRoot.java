package com.deployforge.project;

import com.deployforge.common.error.Exceptions.BadRequestException;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

final class UploadRoot {
    private static final Set<String> IGNORE = Set.of(
            "__MACOSX", "node_modules", "vendor", "coverage", "target", "Thumbs.db", "desktop.ini");
    private static final List<String> MARKERS = List.of(
            "package.json", "pom.xml", "build.gradle", "build.gradle.kts", "requirements.txt",
            "pyproject.toml", "index.html", "Dockerfile", "dockerfile", "docker/Dockerfile");

    private UploadRoot() {}

    static String resolve(Path archive, String requested) {
        try {
            var queue = new ArrayDeque<Path>();
            var roots = new ArrayList<String>();
            queue.add(archive);
            while (!queue.isEmpty()) {
                Path dir = queue.remove();
                if (requested != null && !requested.equals(".")) {
                    // Accept paths relative to the archive or its single wrapper chain.
                    Path selected = dir.resolve(requested).normalize();
                    if (selected.startsWith(archive) && Files.isDirectory(selected, LinkOption.NOFOLLOW_LINKS)) {
                        return relative(archive, selected);
                    }
                } else if (MARKERS.stream().anyMatch(name ->
                        Files.isRegularFile(dir.resolve(name), LinkOption.NOFOLLOW_LINKS))) {
                    if (dir.equals(archive)) return null;
                    roots.add(relative(archive, dir));
                    if (roots.size() == 5) break;
                    continue; // A project's public/index.html is not a second project.
                }
                try (var files = Files.list(dir)) {
                    var children = files.filter(p -> !p.getFileName().toString().startsWith("."))
                            .filter(p -> !IGNORE.contains(p.getFileName().toString()))
                            .filter(p -> Files.isDirectory(p, LinkOption.NOFOLLOW_LINKS))
                            .sorted().toList();
                    if (requested != null && !requested.equals(".") && children.size() != 1) break;
                    queue.addAll(children);
                }
            }
            if (requested != null && !requested.equals(".")) {
                throw new BadRequestException("Root directory not found in the ZIP. Check the folder path.");
            }
            if (roots.size() > 1) {
                throw new BadRequestException("Multiple projects found. Set Root directory to the app folder, e.g. "
                        + String.join(", ", roots));
            }
            return roots.isEmpty() ? null : roots.get(0);
        } catch (IOException e) {
            throw new BadRequestException("Could not inspect the ZIP. Try creating a fresh archive.");
        }
    }

    private static String relative(Path archive, Path dir) {
        return archive.relativize(dir).toString().replace((char) 92, '/');
    }
}
