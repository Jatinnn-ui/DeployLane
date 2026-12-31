package com.deployforge.runtime.docker;

import com.deployforge.runtime.DeploymentRuntime;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.util.concurrent.Executor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Pre-pulls the base images the Dockerfile generator relies on, so the first real deployment does
 * not stall mid-build waiting on a registry pull.
 *
 * <p>Runs once shortly after startup and then daily. Entirely best-effort: a pull failure (engine
 * down, offline dev box) is logged and ignored - it only means the first build pays the pull cost,
 * exactly as before this existed.
 */
@Component
public class BaseImageWarmer {

    private static final Logger log = LoggerFactory.getLogger(BaseImageWarmer.class);
    private static final Duration PULL_TIMEOUT = Duration.ofMinutes(5);

    private final DeploymentRuntime runtime;
    private final Executor executor;

    public BaseImageWarmer(
            DeploymentRuntime runtime,
            @org.springframework.beans.factory.annotation.Qualifier("eventExecutor") Executor executor) {
        this.runtime = runtime;
        this.executor = executor;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void warmOnStartup() {
        // Off the main thread so a slow pull never delays the app becoming ready.
        executor.execute(this::warm);
    }

    /** Refreshes the base images once a day so they stay current and present. */
    @Scheduled(cron = "0 30 3 * * *")
    public void warmDaily() {
        warm();
    }

    private void warm() {
        if (!runtime.checkAvailability().available()) {
            log.info("base_image_warm_skipped reason=docker_unavailable");
            return;
        }
        int pulled = 0;
        for (String image : DockerfileGenerator.baseImages()) {
            if (runtime.pullImage(image, PULL_TIMEOUT)) {
                pulled++;
            }
        }
        log.info("base_image_warm_complete pulled={} total={}", pulled, DockerfileGenerator.baseImages().size());
    }
}
