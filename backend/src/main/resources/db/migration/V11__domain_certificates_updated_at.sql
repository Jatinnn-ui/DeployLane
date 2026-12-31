-- Add missing updated_at column to domain_certificates (should have been in V10)
ALTER TABLE domain_certificates ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
