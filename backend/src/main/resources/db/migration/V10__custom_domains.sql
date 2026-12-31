-- Custom domain and certificate support for project deployments

CREATE TABLE custom_domains (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL,
    domain_name VARCHAR(255) NOT NULL UNIQUE,
    verification_token VARCHAR(64),
    verified_at TIMESTAMPTZ,
    status VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,

    CONSTRAINT fk_custom_domain_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

CREATE INDEX ix_custom_domain_project_status ON custom_domains (project_id, status);
CREATE INDEX ix_custom_domain_verification_token ON custom_domains (verification_token) WHERE verification_token IS NOT NULL;

-- Certificates: self-signed for MVP, Let's Encrypt for production
CREATE TABLE domain_certificates (
    id UUID PRIMARY KEY,
    custom_domain_id UUID NOT NULL,
    cert_pem TEXT NOT NULL,
    key_pem TEXT NOT NULL,
    issued_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    provider VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,

    CONSTRAINT fk_domain_cert_custom_domain FOREIGN KEY (custom_domain_id) REFERENCES custom_domains (id) ON DELETE CASCADE
);

CREATE INDEX ix_domain_certificate_expires ON domain_certificates (expires_at);
CREATE INDEX ix_domain_certificate_custom_domain ON domain_certificates (custom_domain_id);
