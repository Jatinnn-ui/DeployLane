import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Box, Radio, CircleDashed, CircleX, ChevronDown, Check } from 'lucide-react';
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from '@/components/ui/overlay';
import { apiClient } from '@/lib/api-client';
import type { ProjectSummary, DeploymentSummary, PageResponse } from '@/types/api';
import { statusOf } from './ProjectCard';

export const filters = ['All', 'Live', 'Building', 'Failed'];
const icons = [Box, Radio, CircleDashed, CircleX];
const colors = ['body', 'live', 'blue', 'bad'];

function History({ projects }: { projects: ProjectSummary[] }) {
  const [range, setRange] = useState(30);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daily = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() - 29 + index);
    return { date, good: 0, bad: 0 };
  });
  const from = daily[0].date.getTime();
  const results = useQueries({
    queries: projects
      .filter((p) => p.latestDeployment && Date.parse(p.latestDeployment.createdAt) >= from)
      .map((p) => ({
        queryKey: [
          'projects',
          p.id,
          'deployments',
          'overview',
          from,
          p.latestDeployment?.deploymentId,
          p.latestDeployment?.status,
        ],
        staleTime: 60000,
        queryFn: async () => {
          const rows: DeploymentSummary[] = [];
          for (let page = 0; ; page++) {
            const res = await apiClient.get<PageResponse<DeploymentSummary>>(
              '/api/v1/projects/' + p.id + '/deployments?size=50&page=' + page,
            );
            const recent = res.items.filter((d) => Date.parse(d.createdAt) >= from);
            rows.push(...recent);
            if (!res.hasNext || !recent.length || recent.length < res.items.length) break;
          }
          return rows;
        },
      })),
  });
  const buckets = new Map(daily.map((b) => [b.date.getTime(), b]));
  for (const result of results)
    for (const item of result.data ?? []) {
      const bucket = buckets.get(new Date(item.createdAt).setHours(0, 0, 0, 0));
      if (bucket && item.status === 'FAILED') bucket.bad++;
      if (bucket && ['READY', 'STOPPED'].includes(item.status)) bucket.good++;
    }
  const shown = daily.slice(-range);
  const max = Math.max(1, ...shown.map((b) => b.good + b.bad));
  return (
    <div className="history">
      <div className="row">
        Deployments
        <Dropdown>
          <DropdownTrigger className="range">
            Last {range} days <ChevronDown className="ic" />
          </DropdownTrigger>
          <DropdownContent>
            {[7, 14, 30].map((n) => (
              <DropdownItem key={n} onSelect={() => setRange(n)}>
                Last {n} days {n === range && <Check size={15} />}
              </DropdownItem>
            ))}
          </DropdownContent>
        </Dropdown>
      </div>
      {results.some((r) => r.isError) ? (
        <button
          onClick={() =>
            results.forEach((r) => {
              if (r.isError) void r.refetch();
            })
          }
        >
          History unavailable · Retry
        </button>
      ) : results.some((r) => r.isLoading) ? (
        <small>Loading history…</small>
      ) : (
        <div className="bars" aria-label="Daily deployments" role="group">
          {shown.map(({ date, good, bad }, i) => {
            const h = (n: number) => 'calc(' + (100 * n) / max + '% - ' + (good && bad ? 1 : 0) + 'px)';
            return (
              <span
                className="bar"
                key={date.getTime()}
                tabIndex={i === range - 1 ? 0 : -1}
                role="img"
                onKeyDown={(e) => {
                  const next =
                    e.key === 'ArrowLeft'
                      ? e.currentTarget.previousElementSibling
                      : e.key === 'ArrowRight'
                        ? e.currentTarget.nextElementSibling
                        : null;
                  if (next instanceof HTMLElement) {
                    e.preventDefault();
                    next.focus();
                  }
                }}
                aria-label={
                  date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
                  ' · ' +
                  good +
                  ' successful, ' +
                  bad +
                  ' failed'
                }
              >
                {!!bad && <i className="red" style={{ height: h(bad) }} />}
                {!!good && <i style={{ height: h(good) }} />}
                {!bad && !good && <i className="none" style={{ height: 3 }} />}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Summary({
  projects,
  total,
  filter,
  select,
  latestOnly = false,
}: {
  projects: ProjectSummary[];
  total?: number;
  filter: string;
  select: (value: string) => void;
  latestOnly?: boolean;
}) {
  return (
    <section className="summary" aria-label={latestOnly ? 'Filter latest deployments' : 'Workspace summary'}>
      <div className="totals">
        {filters.map((s, i) => {
          const Icon = icons[i];
          return (
            <button
              key={s}
              className="metric"
              data-filter={s.toLowerCase()}
              aria-pressed={(latestOnly || !!i) && s === filter}
              onClick={() => select(filter === s ? 'All' : s)}
              style={{ '--tone': 'var(--' + colors[i] + ')' } as React.CSSProperties}
            >
              <span>
                <Icon className="ic" />
                {i ? (
                  s
                ) : latestOnly ? (
                  'All'
                ) : (
                  <b className="metricname">
                    <em>Total </em>projects
                  </b>
                )}
              </span>
              <strong>
                {total === undefined ? '—' : i ? projects.filter((p) => statusOf(p) === s).length : total}
              </strong>
            </button>
          );
        })}
      </div>
      {!latestOnly && <History projects={projects} />}
    </section>
  );
}
