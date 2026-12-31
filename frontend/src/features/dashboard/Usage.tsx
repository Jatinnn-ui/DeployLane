import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartNoAxesColumnIncreasing, Database } from 'lucide-react';
import { useDeploymentMetrics } from '@/api/deployments';
import { formatBytes, formatPercent } from '@/lib/utils';
import type { ProjectSummary } from '@/types/api';

export function Usage({ projects }: { projects: ProjectSummary[] }) {
  const [selected, setSelected] = useState('');
  const [minutes, setMinutes] = useState(60);
  const project = projects.find(p => p.id === selected) ?? projects[0];
  const { data, isLoading, error, refetch } = useDeploymentMetrics(project?.latestDeployment?.deploymentId, minutes);
  const samples = (data?.history ?? []).map(s => ({
    timestamp: Date.parse(s.sampledAt), memory: s.memoryBytes, cpu: s.cpuPercent,
  })).sort((a, b) => a.timestamp - b.timestamp);
  const date = new Intl.DateTimeFormat(undefined, minutes > 1440
    ? { weekday: 'short', hour: 'numeric' } : { hour: '2-digit', minute: '2-digit' });
  const memory = 'var(--dl-link)';
  const cpu = 'var(--dl-teal)';
  return (
    <section className="overview-panel usage-panel">
      <div className="overview-row">
        <h2>Usage</h2>
        {projects.length > 0 && <select aria-label="Usage project" value={project.id}
          onChange={event => setSelected(event.target.value)}>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>}
        <select aria-label="Usage time range" value={minutes} onChange={event => setMinutes(Number(event.target.value))}>
          <option value={60}>Last hour</option>
          <option value={360}>Last 6 hours</option>
          <option value={1440}>Last 24 hours</option>
          <option value={4320}>Last 3 days</option>
        </select>
      </div>
      <div className="usage-body">
        <dl>
          <div><dt><Database />Memory</dt><dd>{formatBytes(data?.memoryBytes ?? samples.at(-1)?.memory, 1)}</dd></div>
          <div><dt><ChartNoAxesColumnIncreasing />CPU</dt><dd>{formatPercent(data?.cpuPercent ?? samples.at(-1)?.cpu, 1)}</dd></div>
        </dl>
        <div className="usage-plot">
          {!project ? <p>Usage will appear when a project goes live.</p>
            : isLoading ? <p>Loading metrics…</p>
            : error ? <button onClick={() => void refetch()}>Metrics unavailable · Retry</button>
            : !samples.length ? <p>No samples in this time range.</p> : <>
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={samples} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                  <defs>
                    {[memory, cpu].map((color, index) => (
                      <linearGradient key={color} id={`usage-${index}`} x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity={0.44} />
                        <stop offset="100%" stopColor={color} stopOpacity={0.015} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid stroke="var(--dl-border-strong)" strokeDasharray="2 3" />
                  <XAxis dataKey="timestamp" type="number" domain={['dataMin', 'dataMax']} tickFormatter={t => date.format(t)}
                    tickCount={7} minTickGap={15} axisLine={false} tickLine={false} stroke="currentColor" />
                  <YAxis width={63} tickFormatter={n => formatBytes(n, 1)} axisLine={false} tickLine={false} stroke="currentColor" />
                  <YAxis yAxisId="cpu" orientation="right" width={40} domain={[0, 100]} tickFormatter={n => n + '%'}
                    axisLine={false} tickLine={false} stroke="currentColor" />
                  <Tooltip labelFormatter={t => new Date(Number(t)).toLocaleString()}
                    contentStyle={{ background: 'var(--dl-surface)', borderColor: 'var(--dl-border-strong)', borderRadius: 10 }}
                    formatter={(value, name) => name === 'CPU' ? formatPercent(Number(value), 2) : formatBytes(Number(value), 1)} />
                  <Area name="Memory" type="monotone" dataKey="memory" stroke={memory} strokeWidth={2}
                    fill="url(#usage-0)" dot={samples.length <= 14} isAnimationActive={false} />
                  <Area name="CPU" type="monotone" dataKey="cpu" yAxisId="cpu" stroke={cpu} strokeWidth={2}
                    fill="url(#usage-1)" dot={samples.length <= 14} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
              <div className="usage-key"><span>Memory</span><span>CPU</span></div>
            </>}
        </div>
      </div>
    </section>
  );
}
