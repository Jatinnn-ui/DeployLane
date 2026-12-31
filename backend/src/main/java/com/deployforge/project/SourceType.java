package com.deployforge.project;

/** Where a project's code comes from. */
public enum SourceType {
    /** Cloned from a GitHub repository. */
    GITHUB,
    /** Uploaded by the user as an archive - no repository involved. */
    UPLOAD
}
