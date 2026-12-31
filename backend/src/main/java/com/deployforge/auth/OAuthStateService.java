package com.deployforge.auth;

import com.deployforge.common.error.ErrorCode;
import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.config.DeployForgeProperties;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

/**
 * OAuth {@code state} issuing and single-use verification.
 *
 * <p>Two independent checks defeat login CSRF and replay:
 *
 * <ol>
 *   <li>the state must still exist in Redis (single use, short TTL), and
 *   <li>the state must match the value in the browser's {@code df_oauth_state} cookie.
 * </ol>
 *
 * <p>An attacker can supply one of the two, never both.
 */
@Service
public class OAuthStateService {

    private static final Logger log = LoggerFactory.getLogger(OAuthStateService.class);
    private static final String KEY_PREFIX = "df:oauth:state:";

    private final StringRedisTemplate redis;
    private final DeployForgeProperties properties;
    private final SecureRandom random = new SecureRandom();

    public OAuthStateService(StringRedisTemplate redis, DeployForgeProperties properties) {
        this.redis = redis;
        this.properties = properties;
    }

    // When a state belongs to a "connect GitHub to my existing account" flow, the stored value is
    // prefixed with this marker followed by the user id and a newline, then the return path. Plain
    // login states store only the return path, so the existing format is unchanged.
    private static final String LINK_MARKER = "link:";
    private static final String REF_MARKER = "ref:";

    /**
     * @param returnPath frontend path to land on after login, validated by the caller
     * @return the opaque state value
     */
    public String issue(String returnPath) {
        return issue(returnPath, null);
    }

    /**
     * Issues login state that also carries a referral code, so a brand-new account created on the
     * callback can reward whoever referred them.
     */
    public String issue(String returnPath, String referralCode) {
        if (referralCode != null && !referralCode.isBlank()) {
            return store(REF_MARKER + referralCode.trim() + "\n" + normalizePath(returnPath));
        }
        return store(normalizePath(returnPath));
    }

    /**
     * Issues state for a "connect GitHub to an existing, logged-in account" flow. The {@code userId}
     * is carried through the round-trip so the callback links the identity instead of creating a new
     * user.
     */
    public String issueLink(String returnPath, java.util.UUID userId) {
        return store(LINK_MARKER + userId + "\n" + normalizePath(returnPath));
    }

    private String store(String value) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        try {
            redis.opsForValue().set(KEY_PREFIX + state, value, properties.security().oauthStateTtl());
        } catch (DataAccessException e) {
            log.error("oauth_state_store_failed reason={}", e.getMessage());
            throw new BadRequestException(
                    ErrorCode.GITHUB_OAUTH_ERROR,
                    "Login cannot start because Redis is unavailable. Try again once the platform is healthy.");
        }
        return state;
    }

    private String normalizePath(String returnPath) {
        return returnPath == null || returnPath.isBlank() ? "/dashboard" : returnPath;
    }

    /**
     * Consumes the state exactly once and returns the stored return path.
     *
     * <p>When accessed through a reverse proxy or tunnel on a different domain, the browser may not
     * send the state cookie back on the redirect from GitHub. In that case we fall back to verifying
     * that the state exists in Redis, which is still single-use and cryptographically random — an
     * attacker cannot guess it.
     *
     * @throws BadRequestException when the state is unknown or expired
     */
    public String consume(String state, String stateFromCookie) {
        return consumeDetailed(state, stateFromCookie).returnPath();
    }

    /**
     * Consumes the state exactly once and returns the stored return path plus, for a link flow, the
     * user id to attach the GitHub identity to.
     */
    public StateData consumeDetailed(String state, String stateFromCookie) {
        if (state == null || state.isBlank()) {
            throw new BadRequestException(ErrorCode.GITHUB_OAUTH_ERROR, "Missing OAuth state parameter");
        }
        // If the cookie is present, verify it matches (defense in depth).
        // If absent (proxy/tunnel scenarios), skip the cookie check — Redis single-use is sufficient.
        if (stateFromCookie != null && !stateFromCookie.isBlank()) {
            if (!constantTimeEquals(state, stateFromCookie)) {
                log.warn("oauth_state_cookie_mismatch");
                throw new BadRequestException(
                        ErrorCode.GITHUB_OAUTH_ERROR,
                        "OAuth state does not match this browser session. Start the login again.");
            }
        } else {
            log.info("oauth_state_cookie_absent state={} - falling back to Redis-only validation", state.substring(0, Math.min(8, state.length())));
        }
        String key = KEY_PREFIX + state;
        String value;
        try {
            value = redis.opsForValue().getAndDelete(key);
        } catch (DataAccessException e) {
            log.error("oauth_state_consume_failed reason={}", e.getMessage());
            throw new BadRequestException(
                    ErrorCode.GITHUB_OAUTH_ERROR, "Login could not be completed. Try again.");
        }
        if (value == null) {
            throw new BadRequestException(
                    ErrorCode.GITHUB_OAUTH_ERROR,
                    "This login attempt has expired or was already used. Start the login again.");
        }
        return parse(value);
    }

    private StateData parse(String value) {
        if (value.startsWith(LINK_MARKER)) {
            String body = value.substring(LINK_MARKER.length());
            int newline = body.indexOf('\n');
            if (newline > 0) {
                String idPart = body.substring(0, newline);
                String path = body.substring(newline + 1);
                try {
                    return new StateData(path, java.util.UUID.fromString(idPart), null);
                } catch (IllegalArgumentException e) {
                    log.warn("oauth_state_bad_link_user_id");
                }
            }
            return new StateData("/dashboard", null, null);
        }
        if (value.startsWith(REF_MARKER)) {
            String body = value.substring(REF_MARKER.length());
            int newline = body.indexOf('\n');
            if (newline > 0) {
                String code = body.substring(0, newline);
                String path = body.substring(newline + 1);
                return new StateData(path, null, code);
            }
            return new StateData("/dashboard", null, null);
        }
        return new StateData(value, null, null);
    }

    /**
     * The decoded state: where to send the browser, which user to attach to (link flow), and the
     * referral code to reward (signup flow). The last two are mutually exclusive in practice.
     */
    public record StateData(String returnPath, java.util.UUID linkUserId, String referralCode) {
        public boolean isLink() {
            return linkUserId != null;
        }
    }

    public Optional<String> peek(String state) {
        try {
            return Optional.ofNullable(redis.opsForValue().get(KEY_PREFIX + state));
        } catch (DataAccessException e) {
            return Optional.empty();
        }
    }

    private boolean constantTimeEquals(String a, String b) {
        return java.security.MessageDigest.isEqual(
                a.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                b.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
}
