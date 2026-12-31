package com.deployforge.referral;

import com.deployforge.user.UserRepository;
import java.security.SecureRandom;
import org.springframework.stereotype.Service;

/** Generates short, URL-safe, collision-free referral codes. */
@Service
public class ReferralCodeService {

    private static final String ALPHABET =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    private static final int LENGTH = 8;
    private static final int MAX_ATTEMPTS = 10;

    private static final java.util.regex.Pattern CUSTOM_CODE =
            java.util.regex.Pattern.compile("^[a-z0-9](?:[a-z0-9-]{1,18}[a-z0-9])$");
    private static final java.util.Set<String> RESERVED =
            java.util.Set.of(
                    "admin", "deploylane", "support", "api", "login", "signup", "account", "null",
                    "undefined", "root", "system", "help", "about", "pricing", "ref");

    private final UserRepository userRepository;
    private final SecureRandom random = new SecureRandom();

    public ReferralCodeService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /**
     * Normalises and validates a user-chosen code. Returns the canonical (lowercase) form.
     *
     * @throws com.deployforge.common.error.Exceptions.BadRequestException if the code is malformed,
     *     reserved, or already taken
     */
    public String validateAndNormalize(String raw, java.util.UUID forUserId) {
        if (raw == null) {
            throw new com.deployforge.common.error.Exceptions.BadRequestException(
                    "Pick a referral code.");
        }
        String code = raw.trim().toLowerCase();
        if (!CUSTOM_CODE.matcher(code).matches()) {
            throw new com.deployforge.common.error.Exceptions.BadRequestException(
                    "Codes are 3-20 characters: letters, numbers and dashes, not starting or ending with a dash.");
        }
        if (RESERVED.contains(code)) {
            throw new com.deployforge.common.error.Exceptions.BadRequestException(
                    "That code is reserved. Try another.");
        }
        userRepository
                .findByReferralCode(code)
                .filter(owner -> !owner.getId().equals(forUserId))
                .ifPresent(
                        owner -> {
                            throw new com.deployforge.common.error.Exceptions.ConflictException(
                                    "That code is already taken. Try another.");
                        });
        return code;
    }

    /** A code not currently used by any user. */
    public String generateUnique() {
        for (int attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            String code = random8();
            if (!userRepository.existsByReferralCode(code)) {
                return code;
            }
        }
        // Astronomically unlikely with 62^8 space; fall back to a longer code rather than loop forever.
        return random8() + random8();
    }

    private String random8() {
        StringBuilder sb = new StringBuilder(LENGTH);
        for (int i = 0; i < LENGTH; i++) {
            sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }
}
