package com.deployforge.workspace;

/** Lifecycle of a workspace invitation. */
public enum InvitationStatus {
    /** Created and shareable; not yet accepted, revoked or expired. */
    PENDING,
    /** The invitee signed in and joined the workspace. */
    ACCEPTED,
    /** An admin cancelled the invitation before it was accepted. */
    REVOKED
}
