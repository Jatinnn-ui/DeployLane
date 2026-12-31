package com.deployforge.project;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDateTime;
import java.util.UUID;

public class CustomDomainDtos {

    private CustomDomainDtos() {}

    // ================================================================ Requests

    public record AddCustomDomainRequest(String domain) {}

    // ================================================================ Responses

    /** Response when adding a domain: includes verification instructions. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CustomDomainResponse(
            UUID id,
            String domain,
            String status,
            LocalDateTime verifiedAt,
            VerificationRecord verificationRecord,
            String error) {

        public static CustomDomainResponse error(String message) {
            return new CustomDomainResponse(null, null, null, null, null, message);
        }
    }

    /** Instructions for the user to verify domain ownership. */
    public record VerificationRecord(
            String name, String type, String value) {}

    /** Simpler list response. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CustomDomainListItem(UUID id, String domain, String status, LocalDateTime verifiedAt) {}

    // ================================================================ Mappers

    public static CustomDomainResponse toResponse(CustomDomain domain, boolean includeVerification) {
        VerificationRecord verif = null;
        if (includeVerification && domain.getStatus() == CustomDomain.DomainStatus.PENDING_VERIFICATION) {
            String randomId = domain.getVerificationToken().substring(0, Math.min(8, domain.getVerificationToken().length()));
            String recordName = "_deployforge-verify-" + randomId + "." + domain.getDomainName();
            String recordValue = "deployforge-" + randomId + "-" + domain.getVerificationToken();
            verif = new VerificationRecord(recordName, "TXT", recordValue);
        }
        return new CustomDomainResponse(
                domain.getId(),
                domain.getDomainName(),
                domain.getStatus().toString(),
                domain.getVerifiedAt(),
                verif,
                null);
    }

    public static CustomDomainListItem toListItem(CustomDomain domain) {
        return new CustomDomainListItem(
                domain.getId(), domain.getDomainName(), domain.getStatus().toString(), domain.getVerifiedAt());
    }
}
