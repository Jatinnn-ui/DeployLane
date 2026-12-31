package com.deployforge;

import static org.assertj.core.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class StartupSecretsTest {
    private MockEnvironment configured() {
        return new MockEnvironment()
                .withProperty("spring.datasource.password", "synthetic-db-credential-for-testing-only")
                .withProperty("deployforge.security.jwt-secret", "synthetic-signing-material-for-test")
                .withProperty("deployforge.security.encryption-key", "synthetic-encryption-material-for-test");
    }

    @Test void rejectsMissingOrWeakInputsWithoutEchoingThem() {
        for (String property : new String[] {"spring.datasource.password", "deployforge.security.jwt-secret", "deployforge.security.encryption-key"}) {
            for (String value : new String[] {"", "short", "CHANGE_ME_synthetic_launcher_placeholder", "x".repeat(48)}) {
                var env = configured().withProperty(property, value);
                assertThatThrownBy(() -> DeployForgeApplication.validateSecrets(env))
                        .isInstanceOf(IllegalStateException.class)
                        .hasMessageNotContaining("synthetic_launcher_placeholder");
            }
        }
    }

    @Test void rejectsReusedSecrets() {
        var env = configured();
        DeployForgeApplication.validateSecrets(env);
        env.setProperty("spring.datasource.password", env.getRequiredProperty("deployforge.security.jwt-secret"));
        assertThatThrownBy(() -> DeployForgeApplication.validateSecrets(env)).isInstanceOf(IllegalStateException.class);
    }
}
