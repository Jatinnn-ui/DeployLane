package com.deployforge.project;

import static org.assertj.core.api.Assertions.*;
import com.deployforge.common.error.Exceptions.BadRequestException;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class UploadRootTest {
    @TempDir Path archive;

    private void add(String path) throws IOException {
        Path file = archive.resolve(path);
        Files.createDirectories(file.getParent());
        Files.createFile(file);
    }

    @Test void nestedAppWithMetadata() throws IOException {
        add("README.md");
        add("__MACOSX/index.html");
        add("outer/site/package.json");
        add("outer/site/public/index.html");
        add("outer/node_modules/demo/package.json");
        assertThat(UploadRoot.resolve(archive, null)).isEqualTo("outer/site");
        assertThat(UploadRoot.resolve(archive, "site")).isEqualTo("outer/site");
        assertThat(UploadRoot.resolve(archive, "outer/site")).isEqualTo("outer/site");
    }

    @Test void ambiguousRootsRequireSelection() throws IOException {
        add("apps/web/index.html");
        add("apps/api/pom.xml");
        assertThatThrownBy(() -> UploadRoot.resolve(archive, null))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("apps/api, apps/web");
        assertThat(UploadRoot.resolve(archive, "web")).isEqualTo("apps/web");
        assertThatThrownBy(() -> UploadRoot.resolve(archive, "missing")).isInstanceOf(BadRequestException.class);
    }

    @Test void topLevelTakesPriority() throws IOException {
        add("Dockerfile");
        add("web/package.json");
        assertThat(UploadRoot.resolve(archive, null)).isNull();
    }
}
