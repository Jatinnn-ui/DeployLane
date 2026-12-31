import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Clock3,
  GitBranch,
  GitCommitHorizontal,
  History,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { useProjects } from '@/api/projects';
import { useWorkspaceScope } from '@/features/workspace/useWorkspaceScope';
import { ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { statusPresentation } from '@/components/DeploymentStatusBadge';
import { ImportLink } from '@/features/dashboard/ImportLink';
import { Summary } from '@/features/dashboard/Summary';
import { statusOf } from '@/features/dashboard/ProjectCard';
import { ProjectArt } from '@/features/dashboard/ProjectArt';
import { formatDuration, relativeTime } from '@/lib/utils';
import './deployments.css';

export function AllDeploymentsPage() {
  const { current, scope } = useWorkspaceScope();
  const { data, isLoading, isFetching, error, refetch } = useProjects(current?.id);
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [oldest, setOldest] = useState(false);

  // Keep the dashboard artwork index before sorting or filtering the snapshots.
  const rows = (data?.items ?? []).flatMap((project, index) =>
    project.latestDeployment ? [{ project, index, deployment: project.latestDeployment }] : [],
  );
  const term = query.trim().toLowerCase();
  const visible = rows
    .filter(
      ({ project, deployment }) =>
        (filter === 'All' || filter === statusOf(project)) &&
        [
          project.name,
          statusOf(project),
          project.frameworkLabel,
          deployment.branch,
          deployment.commitSha,
          deployment.commitMessage,
          '#' + deployment.deploymentNumber,
          statusPresentation(deployment.status).label,
        ].some((value) => value?.toLowerCase().includes(term)),
    )
    .sort(
      (a, b) => (oldest ? 1 : -1) * (Date.parse(a.deployment.createdAt) - Date.parse(b.deployment.createdAt)),
    );
  const SortIcon = oldest ? ArrowUpNarrowWide : ArrowDownWideNarrow;

  return (
    <div className="deploy-index">
      <div className="page-head">
        <h1>
          Deployments<span>.</span>
        </h1>
        <ImportLink scope={scope} />
      </div>
      <Summary
        projects={rows.map((row) => row.project)}
        total={data ? rows.length : undefined}
        filter={filter}
        select={setFilter}
        latestOnly
      />
      <div className="deploy-tools">
        <h2>Latest per project</h2>
        <label className="deploy-search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search deployments..."
            aria-label="Search deployments"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button className="secondary" onClick={() => setOldest(!oldest)} title="Reverse deployment order">
          <SortIcon size={16} />
          {oldest ? 'Oldest' : 'Newest'}
        </button>
        <button
          className="secondary"
          disabled={isFetching}
          aria-label="Refresh deployments"
          title="Refresh deployments"
          onClick={() => void refetch()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <section className="deploy-table" aria-label="Latest deployments" aria-busy={isFetching}>
        {isLoading ? (
          <SkeletonRows rows={5} className="p-5" />
        ) : error ? (
          <div className="p-5">
            <ErrorState error={error} onRetry={() => void refetch()} />
          </div>
        ) : !visible.length ? (
          <div className="deploy-empty">
            <Send size={24} />
            <h3>{rows.length ? 'No matching deployments' : 'No deployments yet'}</h3>
            {rows.length ? (
              <button
                className="secondary"
                onClick={() => {
                  setQuery('');
                  setFilter('All');
                }}
              >
                Clear filters
              </button>
            ) : (
              <Link to={'/projects' + scope}>View projects</Link>
            )}
          </div>
        ) : (
          <>
            <div className="deploy-columns" aria-hidden="true">
              <span>Project</span>
              <span>Status</span>
              <span>Source</span>
              <span>Duration</span>
              <span>Created</span>
            </div>
            <ul>
              {visible.map(({ project, index, deployment: d }) => {
                const status = statusOf(project);
                const tone = ['Live', 'Building', 'Failed'].includes(status)
                  ? status.toLowerCase()
                  : 'neutral';
                return (
                  <li key={project.id}>
                    <Link className="deploy-record" to={'/deployments/' + d.deploymentId}>
                      <div className="deploy-name">
                        <ProjectArt mark index={index} />
                        <div>
                          <h3 className="cut" title={project.name}>
                            {project.name}
                          </h3>
                          <small>
                            #{d.deploymentNumber}
                            {project.frameworkLabel && ' · ' + project.frameworkLabel}
                          </small>
                        </div>
                      </div>
                      <span className={'status ' + tone}>
                        {status === 'Live' ? status : statusPresentation(d.status).label}
                      </span>
                      <div className="deploy-source">
                        <p className="cut" title={d.commitMessage ?? ''}>
                          {d.commitMessage || 'No commit message'}
                        </p>
                        <small>
                          <GitBranch size={13} />
                          <code className="cut">{d.branch || '—'}</code>
                          {d.commitSha && (
                            <>
                              <GitCommitHorizontal size={14} />
                              <code>{d.commitSha.slice(0, 7)}</code>
                            </>
                          )}
                        </small>
                      </div>
                      <span className="deploy-duration">
                        <Clock3 size={14} />
                        {formatDuration(d.durationMs)}
                      </span>
                      <time dateTime={d.createdAt} title={new Date(d.createdAt).toLocaleString()}>
                        <time dateTime={d.createdAt} title={new Date(d.createdAt).toLocaleString()}>{relativeTime(d.createdAt)}</time>
                      </time>
                    </Link>
                    <Link
                      className="deploy-history"
                      aria-label={'Deployment history for ' + project.name}
                      title="Project deployment history"
                      to={'/projects/' + project.id + '/deployments' + scope}
                    >
                      <History size={17} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
