package com.deployforge.auth;

import com.deployforge.common.error.ErrorCode;
import com.deployforge.common.error.Exceptions.ExternalServiceException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

/**
 * Single use, 60 second tickets that let the SPA start the "connect GitHub" OAuth flow.
 *
 * <p>The flow begins with a browser redirect, which cannot carry a bearer token. So the authenticated
 * SPA exchanges its token for a ticket over HTTPS and the browser hands only the ticket to the start
 * endpoint, which resolves it back to the user id. Same reasoning as {@link WebSocketTicketService}.
 */
@Service
public class OAuthLinkTicketService {

    private static final Logger log = LoggerFactory.getLogger(OAuthLinkTicketService.class);
    private static final String KEY_PREFIX = "df:link:ticket:";
    private static final Duration TTL = Duration.ofSeconds(60);

    private final StringRedisTemplate redis;
    private final SecureRandom random = new SecureRandom();

    public OAuthLinkTicketService(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public Ticket issue(UUID userId) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String ticket = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        try {
            redis.opsForValue().set(KEY_PREFIX + ticket, userId.toString(), TTL);
        } catch (DataAccessException e) {
            log.error("link_ticket_store_failed reason={}", e.getMessage());
            throw new ExternalServiceException(
                    ErrorCode.RUNTIME_UNAVAILABLE, "Connecting GitHub is unavailable because Redis is down");
        }
        return new Ticket(ticket, TTL.toSeconds());
    }

    public Optional<UUID> consume(String ticket) {
        if (ticket == null || ticket.isBlank()) {
            return Optional.empty();
        }
        try {
            String userId = redis.opsForValue().getAndDelete(KEY_PREFIX + ticket);
            return userId == null ? Optional.empty() : Optional.of(UUID.fromString(userId));
        } catch (DataAccessException | IllegalArgumentException e) {
            log.debug("link_ticket_consume_failed reason={}", e.getMessage());
            return Optional.empty();
        }
    }

    public record Ticket(String ticket, long expiresInSeconds) {}
}
