-- Team invitations.
--
-- There is no email delivery in the platform, so an invitation is a shareable link carrying an
-- opaque token (the same shape as a referral link). The inviter sends the link; the invitee opens
-- it, signs in if needed, and accepts - at which point a workspace_members row is created and the
-- invitation is marked ACCEPTED. email / github_username are optional hints shown to the inviter and
-- used to pre-fill, not for silent auto-join (which would be spoofable by email).

CREATE TABLE workspace_invitations (
    id                  UUID PRIMARY KEY,
    workspace_id        UUID        NOT NULL,
    email               VARCHAR(320),
    github_username     VARCHAR(100),
    role                VARCHAR(32) NOT NULL,
    token               VARCHAR(64) NOT NULL,
    status              VARCHAR(16) NOT NULL,
    invited_by_user_id  UUID,
    accepted_by_user_id UUID,
    expires_at          TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL,

    CONSTRAINT fk_invitation_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_invitation_inviter FOREIGN KEY (invited_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_invitation_acceptor FOREIGN KEY (accepted_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT ux_invitation_token UNIQUE (token)
);

CREATE INDEX ix_invitation_workspace_status ON workspace_invitations (workspace_id, status);
