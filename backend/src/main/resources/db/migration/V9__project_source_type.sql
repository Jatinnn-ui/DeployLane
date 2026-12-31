-- Projects can now come from an uploaded archive, not only a GitHub repository. A Google-only user
-- with no GitHub account can upload a zip and deploy it.
--
-- source_type records the origin. For UPLOAD projects the repository_* columns are meaningless, so
-- their NOT NULL constraints are dropped; the archive location is kept in upload_archive_path.
ALTER TABLE projects
    ADD COLUMN source_type VARCHAR(16) NOT NULL DEFAULT 'GITHUB';

ALTER TABLE projects
    ADD COLUMN upload_archive_path VARCHAR(1024);

ALTER TABLE projects ALTER COLUMN repository_owner DROP NOT NULL;
ALTER TABLE projects ALTER COLUMN repository_name DROP NOT NULL;
ALTER TABLE projects ALTER COLUMN repository_url DROP NOT NULL;
ALTER TABLE projects ALTER COLUMN default_branch DROP NOT NULL;
