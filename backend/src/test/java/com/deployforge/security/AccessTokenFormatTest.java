package com.deployforge.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.deployforge.common.error.Exceptions.UnauthenticatedException;
import com.deployforge.config.DeployForgeProperties;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AccessTokenFormatTest {
    @Test
    void acceptsIssuedTokenAndRejectsOtherFormats() {
        var props = mock(DeployForgeProperties.class, RETURNS_DEEP_STUBS);
        when(props.security().jwtSecret()).thenReturn(UUID.randomUUID().toString());
        when(props.security().accessTokenTtl()).thenReturn(Duration.ofMinutes(5));
        var service = new JwtService(props);
        var token = service.issueAccessToken(UUID.randomUUID(), "test", "Test").token();
        assertNotNull(service.verifyAccessToken(token));
        for (String invalid : new String[] {null, "a.b.c.d.e", "a.b.c", "x".repeat(8193)}) {
            assertThrows(UnauthenticatedException.class, () -> service.verifyAccessToken(invalid));
        }
    }
}
