import { GitBranch, GitCommitHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { DeploymentStatusBadge } from '@/components/DeploymentStatusBadge';
import { formatDuration, humanizeEnum, relativeTime, truncate } from '@/lib/utils';
import type { DeploymentSummary } from '@/types/api';

/** One row of deployment history. Dense on purpose: this list is scanned, not read. */
export function DeploymentRow({
  deployment,
  showDetails = false,
}: {
  deployment: DeploymentSummary;
  showDetails?: boolean;
}) {
  return (
    <li>
      <Link to={`/deployments/${deployment.id}`} className="deployment-entry">
        <div className="deployment-label">
          <b>#{deployment.deploymentNumber}</b>
          <DeploymentStatusBadge status={deployment.status} />
          {deployment.promoted && <Badge tone="success">Live</Badge>}
        </div>
        <div className="deployment-commit">
          <p>
            {deployment.status === 'FAILED' && deployment.failureMessage
              ? truncate(deployment.failureMessage, 90)
              : truncate(deployment.commitMessage, 90) || humanizeEnum(deployment.triggerType)}
          </p>
          <div>
            <GitBranch size={13} />
            <span>{deployment.branch}</span>
            {deployment.shortCommitSha && (
              <>
                <GitCommitHorizontal size={14} />
                <code>{deployment.shortCommitSha}</code>
              </>
            )}
          </div>
          {showDetails && (
            <small className="block truncate text-content-secondary">
              {[deployment.environmentName, humanizeEnum(deployment.triggerType)]
                .filter(Boolean)
                .join(' \u00b7 ')}
            </small>
          )}
        </div>
        <div className="deployment-time">
          <span>{relativeTime(deployment.createdAt)}</span>
          <code>{formatDuration(deployment.durationMs)}</code>
        </div>
      </Link>
    </li>
  );
}
