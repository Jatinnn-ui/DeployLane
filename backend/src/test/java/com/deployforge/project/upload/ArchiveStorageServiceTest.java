package com.deployforge.project.upload;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.config.DeployForgeProperties;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;
import org.springframework.mock.web.MockMultipartFile;

/** Tests for safe archive extraction: normal zips extract, attacks are rejected. */
class ArchiveStorageServiceTest {

    private ArchiveStorageService service;

    @TempDir Path tempDir;

    @BeforeEach
    void setUp() {
        DeployForgeProperties.Upload upload =
                new DeployForgeProperties.Upload(100 * 1024 * 1024, 500 * 1024 * 1024, 20000);
        DeployForgeProperties.Deployment deployment = Mockito.mock(DeployForgeProperties.Deployment.class);
        when(deployment.rootPath()).thenReturn(tempDir.toString());
        DeployForgeProperties properties = Mockito.mock(DeployForgeProperties.class);
        when(properties.upload()).thenReturn(upload);
        when(properties.deployment()).thenReturn(deployment);

        service = new ArchiveStorageService(properties);
    }

    private byte[] zipOf(String entryName, String content) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            zip.putNextEntry(new ZipEntry(entryName));
            zip.write(content.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return bytes.toByteArray();
    }

    @Test
    @DisplayName("a normal zip extracts its files into the destination")
    void extractsNormalZip() throws IOException {
        MockMultipartFile file =
                new MockMultipartFile("file", "app.zip", "application/zip", zipOf("index.html", "<h1>hi</h1>"));
        Path dest = Files.createDirectory(tempDir.resolve("out"));

        service.extractMultipartInto(file, dest);

        assertThat(Files.readString(dest.resolve("index.html"))).contains("hi");
    }

    @Test
    @DisplayName("a zip-slip entry escaping the destination is rejected")
    void rejectsZipSlip() throws IOException {
        MockMultipartFile file =
                new MockMultipartFile(
                        "file", "evil.zip", "application/zip", zipOf("../escape.txt", "pwned"));
        Path dest = Files.createDirectory(tempDir.resolve("out2"));

        assertThatThrownBy(() -> service.extractMultipartInto(file, dest))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    @DisplayName("an entry count beyond the limit is rejected")
    void rejectsTooManyEntries() throws IOException {
        DeployForgeProperties.Upload tight =
                new DeployForgeProperties.Upload(100 * 1024 * 1024, 500 * 1024 * 1024, 1);
        DeployForgeProperties.Deployment deployment = Mockito.mock(DeployForgeProperties.Deployment.class);
        when(deployment.rootPath()).thenReturn(tempDir.toString());
        DeployForgeProperties properties = Mockito.mock(DeployForgeProperties.class);
        when(properties.upload()).thenReturn(tight);
        when(properties.deployment()).thenReturn(deployment);
        ArchiveStorageService tightService = new ArchiveStorageService(properties);

        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            zip.putNextEntry(new ZipEntry("a.txt"));
            zip.write("a".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("b.txt"));
            zip.write("b".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        MockMultipartFile file =
                new MockMultipartFile("file", "many.zip", "application/zip", bytes.toByteArray());
        Path dest = Files.createDirectory(tempDir.resolve("out3"));

        assertThatThrownBy(() -> tightService.extractMultipartInto(file, dest))
                .isInstanceOf(BadRequestException.class);
    }
}
