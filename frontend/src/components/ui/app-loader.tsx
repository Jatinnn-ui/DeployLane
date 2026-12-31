/** Uses the document theme before the workspace mounts. */
export function AppLoader() {
  return (
    <div className="lane-loader" role="status">
      <div className="lane-loader-logo" aria-hidden="true" />
      <div className="lane-loader-track" aria-hidden="true" />
      <span className="sr-only">Loading DeployLane...</span>
    </div>
  );
}

export function SectionLoader() {
  return (
    <div role="status" className="space-y-4 p-5">
      <span className="sr-only">Loading section</span>
      <div className="h-8 w-48 animate-pulse rounded-lg bg-surface-alt" />
      <div className="h-40 animate-pulse rounded-xl border border-border-subtle bg-surface-alt" />
    </div>
  );
}
