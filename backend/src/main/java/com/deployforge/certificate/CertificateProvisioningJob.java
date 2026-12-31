package com.deployforge.certificate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Scheduled job to provision certificates for verified custom domains. Runs on startup and hourly
 * thereafter.
 */
@Component
public class CertificateProvisioningJob {

    private static final Logger log = LoggerFactory.getLogger(CertificateProvisioningJob.class);

    private final CertificateProvisioningService certService;

    public CertificateProvisioningJob(CertificateProvisioningService certService) {
        this.certService = certService;
    }

    /** Provision certificates shortly after the application starts up. */
    @EventListener(ApplicationReadyEvent.class)
    public void provisionOnStartup() {
        log.info("certificate_provisioning_job_starting_on_startup");
        try {
            certService.provisionCertificatesForVerifiedDomains();
            log.info("certificate_provisioning_job_completed_on_startup");
        } catch (Exception e) {
            log.error("certificate_provisioning_job_failed_on_startup error={}", e.getMessage(), e);
        }
    }

    /**
     * Provision certificates hourly. This ensures new verified domains get certificates, and expired
     * ones are renewed (when Let's Encrypt integration is added).
     */
    @Scheduled(cron = "0 0 * * * *") // Every hour at :00 minutes
    public void provisionHourly() {
        log.info("certificate_provisioning_job_starting_scheduled");
        try {
            certService.provisionCertificatesForVerifiedDomains();
            log.info("certificate_provisioning_job_completed_scheduled");
        } catch (Exception e) {
            log.error("certificate_provisioning_job_failed_scheduled error={}", e.getMessage(), e);
        }
    }
}
