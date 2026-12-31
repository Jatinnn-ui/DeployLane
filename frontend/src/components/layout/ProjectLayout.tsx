import { SectionLoader } from '@/components/ui/app-loader';
import { ReleaseFlow } from '@/features/deployments/ReleaseFlow';
import { GithubIcon } from '@/components/icons/GithubIcon';
import {
  Activity,
  ArrowLeft,
  ExternalLink,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  Rocket,
  ScrollText,
  Settings,
  Sparkles,
} from 'lucide-react';
import { Suspense, useLayoutEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useProject } from '@/api/projects';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { DeploymentStatusIndicator } from '@/components/DeploymentStatusBadge';
import { DeployButton } from '@/features/deployments/DeployButton';
import { ProjectArt } from '@/features/dashboard/ProjectArt';
import type { ProjectSummary } from '@/types/api';
import './project-details.css';

const PROJECT_NAV = [
  { segment: '', label: 'Overview', icon: LayoutDashboard },
  { segment: 'deployments', label: 'Deployments', icon: Rocket },
  { segment: 'logs', label: 'Logs', icon: ScrollText },
  { segment: 'monitoring', label: 'Monitoring', icon: Activity },
  { segment: 'environment', label: 'Environment', icon: KeyRound },
  { segment: 'ai', label: 'AI DevOps', icon: Sparkles },
  { segment: 'settings', label: 'Settings', icon: Settings },
];

export function ProjectLayout() {
  const { projects, scope } = useOutletContext<{ projects?: ProjectSummary[]; scope: string }>();
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project, isLoading, error, refetch } = useProject(projectId);

  const tabs = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const bar = tabs.current;
    const active = bar?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!bar || !active || bar.scrollWidth <= bar.clientWidth) return;
    const offset = active.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    bar.scrollLeft += offset + (active.offsetWidth - bar.clientWidth) / 2;
  }, [pathname, project?.id]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (error || !project) {
    return <ErrorState error={error} onRetry={() => void refetch()} />;
  }

  const latest = project.latestDeployment;
  const index = Math.max(0, projects?.findIndex((item) => item.id === project.id) ?? 0);

  return (
    <div className="project-details">
      <Link className="project-back" to={'/projects' + scope}>
        <ArrowLeft size={15} /> Projects
      </Link>
      <header className="project-heading">
        <ReleaseFlow />
        <ProjectArt index={index} mark />
        <div className="project-identity">
          <div className="project-title">
            <h1>{project.name}</h1>
            {project.frameworkLabel ? <Badge>{project.frameworkLabel}</Badge> : null}
            {project.status !== 'ACTIVE' ? (
              <Badge tone={project.status === 'ARCHIVED' ? 'danger' : 'warning'}>{project.status}</Badge>
            ) : null}
            {latest ? <span className="inline-flex items-center gap-1 text-xs text-content-secondary">Latest build <DeploymentStatusIndicator status={latest.status} /></span> : null}
          </div>

          <div className="project-source">
            <a
              href={project.repository.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-content-primary"
            >
              <GithubIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {project.repository.fullName}
              {project.repository.isPrivate ? <Badge className="ml-1">private</Badge> : null}
            </a>
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              {project.environments[0]?.branch ?? project.defaultBranch}
            </span>
            {latest?.deploymentUrl ? (
              <a
                href={latest.deploymentUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-mono text-[11px] text-accent-deep transition-colors hover:text-content-primary"
              >
                {latest.deploymentUrl.replace(/^https?:\/\//, '')}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>

        <div className="project-actions">
          {latest?.deploymentUrl ? (
            <Button
              variant="outline"
              size="md"
              onClick={() => window.open(latest.deploymentUrl ?? '', '_blank', 'noopener')}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open app
            </Button>
          ) : null}
          <DeployButton project={project} size="md" />
        </div>
      </header>

      <nav ref={tabs} aria-label="Project" className="project-tabs">
        {PROJECT_NAV.map((item) => (
          <NavLink
            key={item.segment || 'overview'}
            to={item.segment ? `/projects/${project.id}/${item.segment}` : `/projects/${project.id}`}
            end={item.segment === ''}
          >
            <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="project-content">
        <Suspense fallback={<SectionLoader />}><Outlet context={{ project }} /></Suspense>
      </div>
    </div>
  );
}
