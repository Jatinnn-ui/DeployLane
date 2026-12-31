import {
  ArrowUpRight,
  Clock3,
  Copy,
  Ellipsis,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  Pin,
  Terminal,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { GithubIcon } from '@/components/icons/GithubIcon';
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { formatDuration } from '@/lib/utils';
import type { ProjectSummary } from '@/types/api';
import { ProjectArt } from './ProjectArt';

export function statusOf(p: ProjectSummary) {
  switch (p.latestDeployment?.status) {
    case 'READY':
      return 'Live';
    case 'FAILED':
      return 'Failed';
    case 'STOPPED':
      return 'Stopped';
    case 'CANCELLED':
      return 'Cancelled';
    case 'PENDING_APPROVAL':
      return 'Pending';
    case undefined:
      return 'Not deployed';
    default:
      return 'Building';
  }
}
export function age(date: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return Math.floor(minutes / 1440) + 'd ago';
}

export function ProjectCard({
  project: p,
  index,
  pinned,
  toggle,
}: {
  project: ProjectSummary;
  index: number;
  pinned: boolean;
  toggle: () => void;
}) {
  const d = p.latestDeployment;
  const state = statusOf(p);
  const url = d?.deploymentUrl && /^https?:\/\//i.test(d.deploymentUrl) ? d.deploymentUrl : '';
  const repo = p.repository.fullName;
  const github = /^[\w.-]+\/[\w.-]+$/.test(repo) ? 'https://github.com/' + repo : '';
  const project = '/projects/' + p.id;
  const details = d ? '/deployments/' + d.deploymentId : project;
  const navigate = useNavigate();
  const toast = useToast();
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Could not copy', value);
    }
  }
  return (
    <article className="card">
      <ProjectArt index={index} />
      <div className="identity">
        <ProjectArt mark index={index} />
        <div className="name">
          <h3>
            <Link to={project} title={p.name}>
              {p.name}
            </Link>
          </h3>
          <div className="state">
            <span
              className={
                'status ' + (['Live', 'Building', 'Failed'].includes(state) ? state.toLowerCase() : 'neutral')
              }
            >
              {state}
            </span>
            <span>·</span>
            <time dateTime={d?.createdAt ?? p.createdAt}>{age(d?.createdAt ?? p.createdAt)}</time>
            {pinned && <Pin size={14} />}
          </div>
        </div>
      </div>
      <div className="commit">
        <p className="message cut" title={d?.commitMessage ?? ''}>
          {d?.commitMessage || (d ? 'No commit message' : 'No deployments yet')}
        </p>
        <div className="line">
          <span className="inline">
            <GitBranch className="ic" />
            <code>{d?.branch || p.productionBranch || '—'}</code>
          </span>
          <i className="divider" />
          <span className="inline">
            <GitCommitHorizontal className="ic" />
            <code>{d?.commitSha?.slice(0, 7) || '—'}</code>
          </span>
          <span className="inline push">
            <Clock3 className="ic" />
            {formatDuration(d?.durationMs)}
          </span>
        </div>
      </div>
      <div className="card-bottom">
        {url ? (
          <a className="main-link" href={url} target="_blank" rel="noreferrer">
            <Globe className="ic" />
            <span className="cut">{url.replace(/^https?:\/\//, '')}</span>
          </a>
        ) : (
          <Link className="main-link" to={details}>
            <Terminal className="ic" />
            {d ? 'View build logs' : 'View project'}
          </Link>
        )}
        <div className="actions inline">
          {github && (
            <a
              className="repo"
              href={github}
              target="_blank"
              rel="noreferrer"
              title={repo}
              aria-label={'GitHub ' + repo}
            >
              <GithubIcon className="ic" />
            </a>
          )}
          <Dropdown>
            <DropdownTrigger asChild>
              <button className="more" aria-label={'Actions for ' + p.name}>
                <Ellipsis className="ic" />
              </button>
            </DropdownTrigger>
            <DropdownContent>
              <DropdownItem onSelect={() => navigate(details)}>
                <ArrowUpRight size={16} />
                {d ? 'Deployment details' : 'Project details'}
              </DropdownItem>
              <DropdownItem onSelect={toggle}>
                <Pin size={16} />
                {pinned ? 'Unpin' : 'Pin'} project
              </DropdownItem>
              {[
                [url, 'live URL'],
                [github, 'repository URL'],
                [d?.commitSha, 'commit hash'],
              ].map(([value, label]) =>
                value ? (
                  <DropdownItem key={label} onSelect={() => void copy(value)}>
                    <Copy size={16} />
                    Copy {label}
                  </DropdownItem>
                ) : null,
              )}
            </DropdownContent>
          </Dropdown>
        </div>
      </div>
    </article>
  );
}
