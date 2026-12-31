-- Deployment approvals: an environment can require that a deployment be approved by an authorized
-- user before it runs. Deployments to such an environment are held in PENDING_APPROVAL (a new
-- DeploymentStatus string value - the status column is already VARCHAR, so no schema change there).

ALTER TABLE environments
    ADD COLUMN requires_approval BOOLEAN NOT NULL DEFAULT FALSE;
