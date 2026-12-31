import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLoader } from '@/components/ui/app-loader';

import { useAuthStore } from '@/stores/auth-store';

// The direct homepage entry uses the pre-rendered document.
const LandingPage = lazy(() => import('@/features/landing/LandingPage').then(m => ({ default: m.LandingPage })));
const AppShell = lazy(() => import('@/components/layout/AppShell').then(m => ({ default: m.AppShell })));
const ProjectLayout = lazy(() => import('@/components/layout/ProjectLayout').then(m => ({ default: m.ProjectLayout })));
const ReferralLanding = lazy(() => import('@/features/auth/ReferralLanding').then(m => ({ default: m.ReferralLanding })));
const LoginPage = lazy(() => import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const InviteAccept = lazy(() => import('@/features/auth/InviteAccept').then((m) => ({ default: m.InviteAccept })));
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ProjectsListPage = lazy(() => import('@/features/projects/ProjectsListPage').then((m) => ({ default: m.ProjectsListPage })));
const ImportProjectPage = lazy(() => import('@/features/projects/ImportProjectPage').then((m) => ({ default: m.ImportProjectPage })));
const AllDeploymentsPage = lazy(() => import('@/features/deployments/AllDeploymentsPage').then((m) => ({ default: m.AllDeploymentsPage })));
const DeploymentDetailPage = lazy(() => import('@/features/deployments/DeploymentDetailPage').then((m) => ({ default: m.DeploymentDetailPage })));
const DeploymentsPage = lazy(() => import('@/features/deployments/DeploymentsPage').then((m) => ({ default: m.DeploymentsPage })));
const ActivityPage = lazy(() => import('@/features/activity/ActivityPage').then((m) => ({ default: m.ActivityPage })));
const AccountPage = lazy(() => import('@/features/account/AccountPage').then((m) => ({ default: m.AccountPage })));
const EnvironmentPage = lazy(() => import('@/features/environment/EnvironmentPage').then((m) => ({ default: m.EnvironmentPage })));
const MonitoringPage = lazy(() => import('@/features/monitoring/MonitoringPage').then((m) => ({ default: m.MonitoringPage })));
const ProjectLogsPage = lazy(() => import('@/features/logs/ProjectLogsPage').then((m) => ({ default: m.ProjectLogsPage })));
const ProjectOverviewPage = lazy(() => import('@/features/projects/ProjectOverviewPage').then((m) => ({ default: m.ProjectOverviewPage })));
const ProjectSettingsPage = lazy(() => import('@/features/settings/ProjectSettingsPage').then((m) => ({ default: m.ProjectSettingsPage })));
const AiPage = lazy(() => import('@/features/ai/AiPage').then((m) => ({ default: m.AiPage })));
const WorkspaceMembersPage = lazy(() => import('@/features/workspace/WorkspacePages').then((m) => ({ default: m.WorkspaceMembersPage })));
const WorkspaceSettingsPage = lazy(() => import('@/features/workspace/WorkspacePages').then((m) => ({ default: m.WorkspaceSettingsPage })));
const NotFoundPage = lazy(() => import('@/features/errors/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

/**
 * Route guard.
 *
 * Waits for the boot-time session restore before deciding, so a page refresh on a protected route does not
 * flash the login screen. The intended destination is preserved and returned to after sign-in.
 */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const status = useAuthStore((state) => state.status);

  if (status === 'loading') {
    return <AppLoader />;
  }

  if (status === 'anonymous') {
    const target = location.pathname + location.search + location.hash;
    return <Navigate replace to={'/login?returnTo=' + encodeURIComponent(target)} />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  const { pathname } = useLocation();
  useEffect(() => {
    const section = pathname.split('/')[1];
    const titles: Record<string, string> = { login: 'Sign in', invite: 'Workspace invitation', pricing: 'Pricing', dashboard: 'Overview', projects: 'Projects', deployments: 'Deployments', activity: 'Activity', account: 'Account', workspaces: 'Workspace' };
    document.title = !section || section === 'r' ? 'DeployLane — GitHub Deploys' : (titles[section] ?? 'Page not found') + ' — DeployLane';
  }, [pathname]);
  return (
    <Suspense fallback={<AppLoader />}>
      <Routes>
        {/* Public marketing page. The product itself stays behind RequireAuth below. */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/r/:code" element={<ReferralLanding />} />
        <Route path="/invite/:token" element={<InviteAccept />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/projects" element={<ProjectsListPage />} />
          <Route path="/projects/import" element={<ImportProjectPage />} />
          <Route path="/deployments" element={<AllDeploymentsPage />} />
          <Route path="/deployments/:deploymentId" element={<DeploymentDetailPage />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/workspaces/:workspaceSlug/members" element={<WorkspaceMembersPage />} />
          <Route path="/workspaces/:workspaceSlug/settings" element={<WorkspaceSettingsPage />} />

          <Route path="/projects/:projectId" element={<ProjectLayout />}>
            <Route index element={<ProjectOverviewPage />} />
            <Route path="deployments" element={<DeploymentsPage />} />
            <Route path="logs" element={<ProjectLogsPage />} />
            <Route path="monitoring" element={<MonitoringPage />} />
            <Route path="environment" element={<EnvironmentPage />} />
            <Route path="ai" element={<AiPage />} />
            <Route path="settings" element={<ProjectSettingsPage />} />
          </Route>
        </Route>

        {/* Unknown paths show a proper 404 rather than silently redirecting. */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
