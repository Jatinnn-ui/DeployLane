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
