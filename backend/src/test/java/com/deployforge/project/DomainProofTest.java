package com.deployforge.project;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class DomainProofTest {
    @Test void checksOwnershipAndProofBeforeSaving() {
        var records = mock(CustomDomainRepository.class);
        var proof = mock(DomainProof.class);
        var service = new CustomDomainService(records, null, proof);
        var project = UUID.randomUUID();
        var id = UUID.randomUUID();
        var domain = new CustomDomain(project, "app.example.org", "testcode123");
        when(records.findById(id)).thenReturn(Optional.of(domain));
        assertThatThrownBy(() -> service.verifyDomain(UUID.randomUUID(), id))
                .isInstanceOf(CustomDomainService.CustomDomainException.class);
        verifyNoInteractions(proof);
        assertThatThrownBy(() -> service.verifyDomain(project, id))
                .isInstanceOf(CustomDomainService.CustomDomainException.class);
        verify(records, never()).save(any());
        when(proof.matches("_deployforge-verify-testcode.app.example.org",
                "deployforge-testcode-testcode123")).thenReturn(true);
        service.verifyDomain(project, id);
        assertThat(domain.getStatus()).isEqualTo(CustomDomain.DomainStatus.VERIFIED);
    }
}
