import { Activity, ArrowRight, Cpu, Radio, GitBranch, HardDrive, Rocket, Timer } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { useDeployments } from '@/api/deployments';
import { useActivityFeed } from '@/api/platform';
import { useProjectHealth } from '@/api/projects';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { HealthIndicator } from '@/components/DeploymentStatusBadge';
import { ActivityList } from '@/features/activity/ActivityList';
import { DeploymentRow } from '@/features/deployments/DeploymentRow';
import { formatBytes, formatPercent, formatUptime, relativeTime } from '@/lib/utils';
import type { Project } from '@/types/api';

/** Project landing page: current state, resource usage and the last few deployments. */
export function ProjectOverviewPage() {
  const { project } = useOutletContext<{ project: Project }>();
  const {
    data: health,
    isLoading: healthLoading,
    error: healthError,
    refetch: refreshHealth,
  } = useProjectHealth(project.id);
  const {
    data: deployments,
    isLoading: deploymentsLoading,
    error: deploymentsError,
    refetch: refreshDeployments,
  } = useDeployments(project.id);
  const {
    data: activity,
    error: activityError,
    refetch: refreshActivity,
  } = useActivityFeed({ kind: 'project', id: project.id }, 0);

  const memoryPercent =
    health?.memoryBytes != null && health?.memoryLimitBytes
      ? (health.memoryBytes / health.memoryLimitBytes) * 100
      : null;

  return (
    <div className="project-overview">
      {healthError ? (
        <ErrorState error={healthError} onRetry={() => void refreshHealth()} />
      ) : (
        <section className="project-stats" aria-label="Project health">
          <div>
            <h2>
              <Radio />
              Status
            </h2>
            {healthLoading ? (
              <Skeleton className="h-6 w-24" />
            ) : (
              <>
                <HealthIndicator status={health?.status} className="health-value" />
                {health?.detail && <small>{health.detail}</small>}
              </>
            )}
          </div>
          <div>
            <h2>
              <Rocket />
              Current deployment
            </h2>
            {healthLoading ? (
              <Skeleton className="h-6 w-16" />
            ) : health?.deploymentId ? (
              <Link to={`/deployments/${health.deploymentId}`}>
                <strong>#{health.deploymentNumber}</strong>
                <code>{health.commitSha?.slice(0, 7)}</code>
              </Link>
            ) : (
              <span>Nothing live</span>
            )}
          </div>
          <div>
            <h2>
              <Cpu />
              CPU
            </h2>
            {healthLoading ? (
              <Skeleton className="h-6 w-20" />
            ) : (
              <strong>{formatPercent(health?.cpuPercent, 1)}</strong>
            )}
          </div>
          <div>
            <h2>
              <HardDrive />
              Memory
            </h2>
            {healthLoading ? (
              <Skeleton className="h-6 w-24" />
            ) : (
              <>
                <div>
                  <strong>{formatBytes(health?.memoryBytes)}</strong>
                  {health?.memoryLimitBytes != null && (
                    <small> / {formatBytes(health.memoryLimitBytes)}</small>
                  )}
                </div>
                {memoryPercent !== null && (
                  <div className="memory-track">
                    <div
                      className={
                        memoryPercent > 85 ? 'bg-danger' : memoryPercent > 65 ? 'bg-warning' : 'bg-accent'
                      }
                      style={{ width: `${Math.min(memoryPercent, 100)}%` }}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
      <div className="project-panels">
        <div>
          <Card>
            <CardHeader
              title="Recent deployments"
              icon={<Rocket className="h-4 w-4" />}
              actions={
                <Link
                  to={`/projects/${project.id}/deployments`}
                  className="text-[12px] text-content-secondary transition-colors hover:text-content-primary"
                >
                  View all <ArrowRight className="inline size-3.5" />
                </Link>
              }
            />
            <CardBody className="p-0">
              {deploymentsLoading ? (
                <SkeletonRows rows={4} className="p-4" />
              ) : deploymentsError ? (
                <ErrorState error={deploymentsError} onRetry={() => void refreshDeployments()} />
              ) : !deployments || deployments.items.length === 0 ? (
                <EmptyState
                  icon={Rocket}
                  title="No deployments yet"
                  description={`Deploy the ${project.environments[0]?.branch ?? project.defaultBranch} branch to get started.`}
                  className="py-10"
                />
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {deployments.items.slice(0, 6).map((deployment) => (
                    <DeploymentRow key={deployment.id} deployment={deployment} />
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Recent activity" icon={<Activity className="h-4 w-4" />} />
            <CardBody className="p-0">
              {activityError ? (
                <ErrorState error={activityError} onRetry={() => void refreshActivity()} />
              ) : !activity ? (
                <SkeletonRows rows={3} className="p-4" />
              ) : activity.items.length === 0 ? (
                <EmptyState title="Nothing yet" className="py-8" />
              ) : (
                <ActivityList entries={activity.items.slice(0, 6)} compact />
              )}
            </CardBody>
          </Card>
        </div>
        <div>
          <Card>
            <CardHeader title="Environments" icon={<GitBranch className="h-4 w-4" />} />
            <CardBody className="space-y-3">
              {!project.environments.length && (
                <p className="text-sm text-content-secondary">No environments configured</p>
              )}
              {project.environments.map((environment) => (
                <div key={environment.id} className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-[13px] text-content-primary">
                      {environment.name}
                      {environment.type === 'PRODUCTION' && environment.name.toLowerCase() !== 'production' ? (
                        <Badge tone="accent">production</Badge>
                      ) : null}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-content-muted">
                      {environment.branch} · {environment.variableCount} variables
                    </p>
                  </div>
                  <Badge tone={environment.autoDeployEnabled ? 'success' : 'neutral'}>
                    {environment.autoDeployEnabled ? 'auto deploy' : 'manual'}
                  </Badge>
                </div>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Runtime" icon={<Timer className="h-4 w-4" />} />
            <CardBody>
              <dl className="runtime-list">
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-content-muted">Uptime</dt>
                  <dd className="mt-1 text-[13px] tabular-nums text-content-primary">
                    {formatUptime(health?.uptimeSeconds)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-content-muted">Restarts</dt>
                  <dd className="mt-1 text-[13px] tabular-nums text-content-primary">
                    {health?.restartCount ?? '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-content-muted">Container</dt>
                  <dd className="mt-1 text-[13px] text-content-primary">{health?.containerStatus ?? '-'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-content-muted">Sampled</dt>
                  <dd className="mt-1 text-[13px] text-content-primary">
                    {relativeTime(health?.lastSampledAt)}
                  </dd>
                </div>
              </dl>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
