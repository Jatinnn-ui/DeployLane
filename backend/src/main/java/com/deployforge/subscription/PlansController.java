package com.deployforge.subscription;

import com.deployforge.config.DeployForgeProperties;
import com.deployforge.subscription.dto.PlanDtos.PlanInfo;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public catalogue of plans, so the pricing page and the enforcement layer never drift. */
@RestController
@RequestMapping("/api/v1/plans")
@Tag(name = "Plans", description = "Subscription tiers")
public class PlansController {

    private final DeployForgeProperties properties;

    public PlansController(DeployForgeProperties properties) {
        this.properties = properties;
    }

    @GetMapping
    @SecurityRequirements
    @Operation(summary = "List the subscription tiers")
    public List<PlanInfo> plans() {
        return List.of(
                new PlanInfo(
                        Plan.FREE.name(),
                        Plan.FREE.displayName(),
                        properties.plans().freeMaxProjects(),
                        Plan.FREE.comingSoon(),
                        Plan.FREE.active()),
                new PlanInfo(
                        Plan.PRO.name(),
                        Plan.PRO.displayName(),
                        0, // unlimited once launched
                        Plan.PRO.comingSoon(),
                        Plan.PRO.active()));
    }
}
