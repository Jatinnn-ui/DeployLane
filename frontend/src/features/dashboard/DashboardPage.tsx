import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Check,
  ChevronRight,
  CircleCheck,
  CircleX,
  LayoutGrid,
  List,
  Package,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import { ImportLink } from './ImportLink';
import { useActivityFeed } from '@/api/platform';
import { useProjects } from '@/api/projects';
import { useWorkspaceScope } from '@/features/workspace/useWorkspaceScope';
import { Dropdown, DropdownTrigger, DropdownContent, DropdownItem } from '@/components/ui/overlay';
import { ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { humanizeEnum } from '@/lib/utils';
import type { ActivityEntry, ProjectSummary } from '@/types/api';
import { age, ProjectCard, statusOf } from './ProjectCard';
import { Summary, filters } from './Summary';

function classify(e: ActivityEntry) {
  const failed = e.action.endsWith('FAILED');
  const build = e.action === 'DEPLOYMENT_CREATED' || (failed && String(e.metadata?.stage).includes('BUILD'));
  const ok = e.action === 'DEPLOYMENT_SUCCEEDED';
  return {
    failed,
    build,
    ok,
    deploy: !build && e.action.startsWith('DEPLOYMENT_'),
    label: ok
      ? 'Deployed to production'
      : build
        ? failed
          ? 'Build failed'
          : 'Build started'
        : humanizeEnum(e.action),
  };
}

function Feed({ items }: { items: ProjectSummary[] }) {
  const { current, scope } = useWorkspaceScope();
  const [tab, setTab] = useState('All');
  const { data, error, refetch } = useActivityFeed(
    current ? { kind: 'workspace', id: current.id } : { kind: 'global' },
  );
  const entries = data?.items
    .filter((e) => {
      const t = classify(e);
      return tab === 'All' || (tab === 'Errors' ? t.failed : tab === 'Builds' ? t.build : t.deploy);
    })
    .slice(0, 6);
  return (
    <section className="feed">
      <div className="heading">
        <h2>Recent activity</h2>
        <Link className="ghost" to={'/activity' + scope}>
          View all <ChevronRight className="ic" />
        </Link>
      </div>
      <div className="feedpanel">
        <div className="feednav" role="group" aria-label="Activity filter">
          {['All', 'Deploys', 'Builds', 'Errors'].map((t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="entries">
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : !entries ? (
            <SkeletonRows rows={5} />
          ) : !entries.length ? (
            <div className="empty">No recent {tab === 'All' ? 'activity' : tab.toLowerCase()}</div>
          ) : (
            entries.map((e) => {
              const { failed, ok, label } = classify(e);
              const Icon = ok ? CircleCheck : failed ? CircleX : Package;
              const project = items.find((p) => p.id === e.projectId);
              const name =
                project?.name ??
                String(e.metadata?.name ?? e.metadata?.repository ?? e.actorName ?? 'Workspace');
              const number = e.metadata?.deploymentNumber;
              const target =
                e.resourceType === 'DEPLOYMENT' && e.resourceId
                  ? '/deployments/' + e.resourceId
                  : project
                    ? '/projects/' + project.id
                    : '/activity' + scope;
              return (
                <Link key={e.id} className="entry" to={target}>
                  <span className={'entryicon ' + (failed ? 'fail' : ok ? 'ok' : '')}>
                    <Icon className="ic" />
                  </span>
                  <span className="entrycopy">
                    <span className="inline">
                      <b className="cut">{name}</b>
                      {number != null && <span className="runid">#{String(number)}</span>}
                    </span>
                    <small className="cut" title={label}>
                      {label}
                    </small>
                  </span>
                  <time title={new Date(e.createdAt).toLocaleString()} dateTime={e.createdAt}>{age(e.createdAt)}</time>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

export function DashboardPage({ wide = false }: { wide?: boolean }) {
  const { current, scope } = useWorkspaceScope();
  const { pins, togglePin } = useOutletContext<{ pins: string[]; togglePin: (id: string) => void }>();
  const { data, error, refetch, isLoading } = useProjects(current?.id);
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [az, setAz] = useState(false);
  const [list, setList] = useState(() => localStorage.getItem('dl.projectLayout') === 'list');
  const items = data?.items ?? [];
  const visible = items
    .map((p, index) => ({ p, index }))
    .filter(
      ({ p }) =>
        (filter === 'All' || filter === statusOf(p)) &&
        [
          p.name,
          p.repository.fullName,
          p.frameworkLabel,
          p.latestDeployment?.commitMessage,
          p.latestDeployment?.deploymentUrl,
          p.productionBranch,
          p.latestDeployment?.commitSha,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(pins.includes(b.p.id)) - Number(pins.includes(a.p.id)) ||
        (az ? a.p.name.localeCompare(b.p.name) : 0),
    );
  return (
    <>
      <div className="page-head">
        <h1>
          {wide ? 'Projects' : 'Overview'}
          <span>.</span>
        </h1>
        <ImportLink scope={scope} />
      </div>
      {!wide && <Summary projects={items} total={data?.totalItems} filter={filter} select={setFilter} />}
      <div className={wide ? 'widecards' : 'columns'}>
        <section>
          <div className="heading">
            {wide ? (
              <label className="inline-search">
                <Search className="ic" />
                <input
                  type="search"
                  aria-label="Search projects"
                  placeholder="Search projects…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            ) : (
              <h2>Projects</h2>
            )}
            <div className="tools">
              <Dropdown>
                <DropdownTrigger className="filterBtn" aria-pressed={filter !== 'All'}>
                  <SlidersHorizontal className="ic" />
                  {filter === 'All' ? 'Filter' : filter}
                </DropdownTrigger>
                <DropdownContent>
                  {filters.map((f) => (
                    <DropdownItem key={f} onSelect={() => setFilter(f)}>
                      {f === 'All' ? 'All statuses' : f}
                      {filter === f && <Check size={15} />}
                    </DropdownItem>
                  ))}
                </DropdownContent>
              </Dropdown>
              {wide && (
                <button className="filterBtn" onClick={() => setAz(!az)}>
                  <ArrowUpDown className="ic" />
                  {az ? 'Name' : 'Recent'}
                </button>
              )}
              <div className="segmented" role="group" aria-label="Project layout">
                {[LayoutGrid, List].map((Icon, i) => (
                  <button
                    key={i}
                    aria-pressed={!!i === list}
                    aria-label={i ? 'List view' : 'Grid view'}
                    onClick={() => {
                      setList(!!i);
                      localStorage.setItem('dl.projectLayout', i ? 'list' : 'grid');
                    }}
                  >
                    <Icon className="ic" />
                  </button>
                ))}
              </div>
            </div>
          </div>
          {error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <SkeletonRows rows={5} />
          ) : !visible.length ? (
            <div className="empty">
              <strong>
                {!items.length
                  ? 'No projects yet'
                  : filter === 'Building'
                    ? 'No builds in progress'
                    : 'No matching projects'}
              </strong>
              {items.length ? (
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
                <p>Import a repository to deploy your first project.</p>
              )}
            </div>
          ) : (
            <div className={'cards ' + (list ? 'list' : 'grid')}>
              {visible.map(({ p, index }) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  index={index}
                  pinned={pins.includes(p.id)}
                  toggle={() => togglePin(p.id)}
                />
              ))}
            </div>
          )}
        </section>
        {!wide && <Feed items={items} />}
      </div>
    </>
  );
}
