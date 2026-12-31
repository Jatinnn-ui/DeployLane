import { SectionLoader } from '@/components/ui/app-loader';
import { Suspense, useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Gift,
  Layers,
  LogOut,
  Menu,
  Moon,
  PanelLeft,
  Search,
  Sun,
  X,
} from 'lucide-react';
import {
  ActivityIcon,
  DeploymentsIcon,
  DocumentationIcon,
  MembersIcon,
  OverviewIcon,
  ProjectsIcon,
  SettingsIcon,
} from '@/components/icons/WorkspaceIcons';
import {
  useCredits,
  useMarkNotificationsRead,
  useNotifications,
  usePlatformHealth,
  useUnreadNotificationCount,
} from '@/api/platform';
import { useProjects } from '@/api/projects';
import { useWorkspaceScope } from '@/features/workspace/useWorkspaceScope';
import { ProjectArt } from '@/features/dashboard/ProjectArt';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/overlay';
import { EmptyState } from '@/components/ui/feedback';
import { useThemeStore } from '@/stores/theme-store';
import { PlatformStatusBanner } from '@/components/layout/PlatformStatusBanner';
import { useAuthStore } from '@/stores/auth-store';
import { cn, formatCredits, relativeTime } from '@/lib/utils';
import './workspace.css';

function useScreen(query: string) {
  const [matches, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const change = () => set(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [query]);
  return matches;
}

function ProfileAvatar({ src, initials }: { src?: string; initials: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="avatar">{initials}</span>;
  return (
    <img
      className="avatar"
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function AppShell() {
  const { workspaces, current, scope } = useWorkspaceScope();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const { data: credits } = useCredits();
  const { data: health } = usePlatformHealth();
  const { data } = useProjects(current?.id);
  const location = useLocation();
  const navigate = useNavigate();
  const mobile = useScreen('(max-width:56rem)');
  const tablet = useScreen('(max-width:70rem)');
  const [collapsed, setCollapsed] = useState<boolean | null>(() =>
    localStorage.getItem('dl.sidebar') === null ? null : localStorage.getItem('dl.sidebar') === 'rail',
  );
  const rail = !mobile && (collapsed ?? tablet);
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState('');
  const pinKey = 'dl.pins.' + user?.id;
  const [pins, setPins] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(pinKey) || '[]');
    } catch {
      return [];
    }
  });
  function togglePin(id: string) {
    const next = pins.includes(id) ? pins.filter((item) => item !== id) : [...pins, id];
    setPins(next);
    localStorage.setItem(pinKey, JSON.stringify(next));
  }
  const pinned = (data?.items ?? []).map((p, i) => ({ p, i })).filter(({ p }) => pins.includes(p.id));
  const openSearch = () => {
    setTerm('');
    setDrawer(false);
    setSearch(true);
  };
  useEffect(() => {
    setDrawer(false);
    setSearch(false);
  }, [location, mobile]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!drawer) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.querySelector<HTMLButtonElement>('[data-act=dismissNav]')?.focus();
    return () => {
      document.body.style.overflow = old;
    };
  }, [drawer]);
  const links = [
    { name: 'Overview', to: '/dashboard' + scope, icon: OverviewIcon },
    { name: 'Projects', to: '/projects' + scope, icon: ProjectsIcon },
    { name: 'Deployments', to: '/deployments' + scope, icon: DeploymentsIcon },
    { name: 'Activity', to: '/activity' + scope, icon: ActivityIcon },
    ...(current
      ? [
          { name: 'Members', to: '/workspaces/' + current.slug + '/members', icon: MembersIcon },
          { name: 'Settings', to: '/workspaces/' + current.slug + '/settings', icon: SettingsIcon },
        ]
      : []),
  ];
  const nav = links.map(({ name, to, icon: Icon }) => (
    <NavLink key={name} to={to} title={name} aria-label={name} className="navItem">
      <Icon className="ic" />
      <span className="navLabel">{name}</span>
    </NavLink>
  ));
  const results = [
    ...links,
    { name: 'Import repository', to: '/projects/import' + scope, icon: ProjectsIcon },
    { name: 'Account', to: '/account', icon: MembersIcon },
    ...(data?.items ?? []).map((p) => ({ name: p.name, to: '/projects/' + p.id, icon: ProjectsIcon })),
  ].filter((x) => x.name.toLowerCase().includes(term.toLowerCase().trim()));
  const dash = ['/dashboard', '/projects', '/deployments'].includes(location.pathname.replace(/\/$/, ''));
  const sidebarLabel = mobile ? 'Open sidebar' : rail ? 'Expand sidebar' : 'Collapse sidebar';
  const avatarUrl = user?.avatarUrl?.trim();
  const initials = (user?.name || user?.githubUsername || '?')
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const themeLabel = 'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' theme';
  const workspaceMenu = (
    <Dropdown>
      <DropdownTrigger className="workspace">
        <span className="workspaceIcon" data-icon="layers">
          <Layers className="ic" />
        </span>
        <span className="wsname">{current?.name ?? 'Workspace'}</span>
        <span className="menuCaret" aria-hidden="true" />
      </DropdownTrigger>
      <DropdownContent align="start">
        {workspaces?.map((w) => (
          <DropdownItem
            key={w.id}
            onSelect={() => navigate('/dashboard?workspace=' + encodeURIComponent(w.slug))}
          >
            {w.name}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
  return (
    <div data-theme={theme} className={cn('dl-workspace', rail && 'rail', drawer && 'drawer')}>
      <div id="scrim" hidden={!drawer} onClick={() => setDrawer(false)} />
      <aside id="sidebar" inert={mobile && !drawer} aria-label="Workspace sidebar">
        <div className="brandRow">
          <a className="logo" href="/" aria-label="DeployLane home" />
          <button
            className="square"
            data-act="dismissNav"
            aria-label="Close sidebar"
            onClick={() => setDrawer(false)}
          >
            <X className="ic" />
          </button>
        </div>
        <div className="sideBody">
          {mobile && workspaceMenu}
          <nav id="navigation" aria-label="Main navigation">
            <div className="navGroup">{nav.slice(0, 4)}</div>
            <div className="navGroup secondaryGroup">
              <div className="groupTitle">Workspace</div>
              <div className="navGroup">{nav.slice(4)}</div>
              <a
                className="navItem"
                title="Documentation"
                aria-label="Documentation"
                href="https://github.com/Jatinnn-ui/DeployLane#readme"
                target="_blank"
                rel="noreferrer"
              >
                <DocumentationIcon className="ic" />
                <span className="navLabel">Documentation</span>
              </a>
            </div>
          </nav>
          {!!pinned.length && (
            <section id="pinned" className="navGroup secondaryGroup">
              <div className="groupTitle">Pinned</div>
              {pinned.map(({ p, i }) => (
                <Link key={p.id} className="navItem" to={'/projects/' + p.id} title={p.name}>
                  <ProjectArt mark index={i} />
                  <span className="navLabel cut">{p.name}</span>
                </Link>
              ))}
            </section>
          )}
          <Link to="/account#referrals" className="invite" aria-label="Refer a friend" title="Refer a friend">
            <span className="inviteArt" aria-hidden="true">
              <span className="inviteMachine" />
            </span>
            <span className="giftIcon" data-icon="gift">
              <Gift className="ic" />
            </span>
            <strong>Refer a friend</strong>
            <span>
              You both get <b>$2.50</b> in credits when they deploy.
            </span>
          </Link>
        </div>
        <div className="sideBase">
          <Dropdown>
            <DropdownTrigger className="profile" aria-label="Account menu">
              <ProfileAvatar key={`${user?.id}:${avatarUrl}`} src={avatarUrl} initials={initials} />
              <span className="profileText">
                <strong className="cut">{user?.name}</strong>
                <small className="cut">@{user?.githubUsername}</small>
              </span>
              <span className="menuCaret" aria-hidden="true" />
            </DropdownTrigger>
            <DropdownContent align="start">
              <DropdownLabel>{user?.name}</DropdownLabel>
              <DropdownItem onSelect={() => navigate('/account')}>
                Account{credits ? ' · ' + formatCredits(credits.balance) : ''}
              </DropdownItem>
              <DropdownItem onSelect={() => navigate('/account#referrals')}>Refer a friend</DropdownItem>
              <DropdownSeparator />
              <DropdownItem
                destructive
                onSelect={async () => {
                  await logout();
                  navigate('/login', { replace: true });
                }}
              >
                <LogOut size={15} />
                Sign out
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      </aside>
      <div id="workspaceFrame" inert={drawer}>
        <header>
          <div className="wrap top">
            <button
              className="square"
              id="sidebarToggle"
              aria-label={sidebarLabel}
              aria-expanded={mobile ? drawer : !rail}
              aria-controls="sidebar"
              onClick={() => {
                if (mobile) setDrawer(true);
                else {
                  setCollapsed(!rail);
                  localStorage.setItem('dl.sidebar', rail ? 'full' : 'rail');
                }
              }}
            >
              {mobile ? <Menu className="ic" /> : <PanelLeft className="ic" />}
            </button>
            <a className="logo smallBrand" href="/" aria-label="DeployLane home" />
            <span className="barSep" />
            {!mobile && workspaceMenu}
            <div className="utilities">
              {health && (
                <span className="health">
                  <i style={health.status === 'UP' ? undefined : { background: 'var(--bad)' }} />
                  {health.status === 'UP' ? 'All systems operational' : 'Degraded service'}
                </span>
              )}
              <button className="search" aria-label="Search workspace" onClick={openSearch}>
                <span data-icon="search">
                  <Search className="ic" />
                </span>
                <span>Search…</span>
                <kbd>Ctrl K</kbd>
              </button>
              <button className="square" aria-label={themeLabel} title={themeLabel} onClick={toggleTheme}>
                {theme === 'dark' ? <Sun className="ic" /> : <Moon className="ic" />}
              </button>
              <NotificationMenu />
            </div>
          </div>
        </header>
        <div className="app-page">
          <PlatformStatusBanner />
        </div>
        {dash ? (
          <main className="wrap" id="main">
            <Suspense fallback={<SectionLoader />}><Outlet context={{ pins, togglePin }} /></Suspense>
          </main>
        ) : (
          <div className="app-page">
            <main id="main" className="workspace-view">
              <Suspense fallback={<SectionLoader />}><Outlet context={{ projects: data?.items, scope }} /></Suspense>
            </main>
          </div>
        )}
      </div>
      <Dialog open={search} onOpenChange={setSearch}>
        <DialogContent title="Search workspace" description="Find projects and workspace pages">
          <input
            autoFocus
            type="search"
            placeholder="Search…"
            aria-label="Search workspace"
            className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 text-sm"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) {
                setSearch(false);
                navigate(results[0].to);
              }
            }}
          />
          <div className="workspace-results" aria-label="Search results" role="navigation">
            {results.map(({ name, to, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setSearch(false)}
                className="workspace-result"
              >
                <Icon size={17} aria-hidden="true" />
                <span>{name}</span>
              </Link>
            ))}
            {!results.length && <p role="status">No matching projects or pages</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NotificationMenu() {
  const { data: unread } = useUnreadNotificationCount();
  const { data: notifications } = useNotifications(0);
  const markAllRead = useMarkNotificationsRead();
  const navigate = useNavigate();
  const count = unread?.count ?? 0;

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          className={cn('square notify', count > 0 && 'unread')}
          aria-label={count > 0 ? `${count} unread notifications` : 'Notifications'}
        >
          <Bell className="ic" />
        </button>
      </DropdownTrigger>
      <DropdownContent className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <p className="text-[14px] font-medium text-content-primary">Notifications</p>
          {count > 0 ? (
            <Button variant="link" size="sm" onClick={() => markAllRead.mutate()}>
              Mark all read
            </Button>
          ) : null}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {!notifications || notifications.items.length === 0 ? (
            <EmptyState
              title="Nothing yet"
              description="Deployment results and health alerts appear here."
              className="py-8"
            />
          ) : (
            notifications.items.map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={() =>
                  notification.deploymentId
                    ? navigate(`/deployments/${notification.deploymentId}`)
                    : undefined
                }
                className={cn(
                  'block w-full border-b border-border-subtle px-4 py-3 text-left transition-colors last:border-0 hover:bg-surface-hover',
                  !notification.read && 'bg-accent-soft',
                )}
              >
                <p className="text-[13px] font-medium text-content-primary">{notification.title}</p>
                {notification.message ? (
                  <p className="mt-0.5 line-clamp-2 text-[12px] text-content-secondary">
                    {notification.message}
                  </p>
                ) : null}
                <p className="mt-1 text-[11px] text-content-muted">{relativeTime(notification.createdAt)}</p>
              </button>
            ))
          )}
        </div>
      </DropdownContent>
    </Dropdown>
  );
}
