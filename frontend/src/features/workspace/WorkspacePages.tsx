import * as RoleMenu from '@radix-ui/react-select';
import { Crown, Check, ChevronDown } from 'lucide-react';
import { GithubIcon } from '@/components/icons/GithubIcon';
import { Copy, Link2, Shield, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  useAddWorkspaceMember,
  useCreateInvitation,
  useRemoveMember,
  useRevokeInvitation,
  useUpdateMemberRole,
  useWorkspaceInvitations,
  useWorkspaceMembers,
  useWorkspaces,
} from '@/api/platform';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState, InlineNotice, SkeletonRows } from '@/components/ui/feedback';
import { Input } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page';
import { useToast } from '@/components/ui/toast';
import { NotificationChannelsSection } from '@/features/workspace/NotificationChannelsSection';
import { absoluteTime, humanizeEnum, relativeTime } from '@/lib/utils';
import type { Permission, WorkspaceRole } from '@/types/api';

function RolePicker({ id, value, onChange, label }: {
  id?: string;
  value: WorkspaceRole;
  onChange: (value: WorkspaceRole) => void;
  label?: string;
}) {
  return (
    <RoleMenu.Root value={value} onValueChange={(next) => onChange(next as WorkspaceRole)}>
      <RoleMenu.Trigger id={id} aria-label={label} className="role-trigger">
        <RoleMenu.Value />
        <RoleMenu.Icon><ChevronDown size={15} /></RoleMenu.Icon>
      </RoleMenu.Trigger>
      <RoleMenu.Portal>
        <RoleMenu.Content position="popper" sideOffset={5} collisionPadding={10} className="role-options">
          <RoleMenu.Viewport>
            {(['ADMIN', 'DEVELOPER', 'VIEWER'] as const).map(role => (
              <RoleMenu.Item key={role} value={role} className="role-choice">
                <RoleMenu.ItemText>{humanizeEnum(role)}</RoleMenu.ItemText>
                <RoleMenu.ItemIndicator><Check size={15} /></RoleMenu.ItemIndicator>
              </RoleMenu.Item>
            ))}
          </RoleMenu.Viewport>
        </RoleMenu.Content>
      </RoleMenu.Portal>
    </RoleMenu.Root>
  );
}

function RoleBadge({ role }: { role: WorkspaceRole }) {
  return role === 'OWNER' ? (
    <span className="owner-role"><Crown size={14} aria-hidden />Owner</span>
  ) : <Badge>{humanizeEnum(role)}</Badge>;
}

const ROLE_DESCRIPTIONS: Record<WorkspaceRole, string> = {
  OWNER: 'Full control, including workspace settings and membership.',
  ADMIN: 'Manages projects, environments, variables, deployments and rollbacks.',
  DEVELOPER: 'Deploys, redeploys, cancels and reads everything. Cannot change configuration.',
  VIEWER: 'Read only.',
};

/** Shareable-link invitations: create one, copy its link, and revoke pending ones. */
function InvitationsCard({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const { data: invitations, isLoading } = useWorkspaceInvitations(workspaceId);
  const createInvitation = useCreateInvitation(workspaceId);
  const revokeInvitation = useRevokeInvitation(workspaceId);
  const toast = useToast();

  const [label, setLabel] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('DEVELOPER');

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied', 'Share it with the person you want to invite.');
    } catch {
      toast.error('Could not copy', 'Copy the link manually.');
    }
  };

  return (
    <Card>
      <CardHeader
        title="Invite by link"
        description="Create a link and share it. The person signs in and accepts to join - no account needed up front."
        icon={<Link2 className="h-4 w-4" />}
      />
      <CardBody className="space-y-4">
        {isLoading ? (
          <SkeletonRows rows={2} />
        ) : invitations && invitations.length > 0 ? (
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle">
            {invitations.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                <div className="min-w-[8rem] flex-1">
                  <p className="truncate text-[13px] text-content-primary">
                    {invite.email || invite.githubUsername || 'Anyone with the link'}
                  </p>
                  <p className="truncate text-[11px] text-content-muted">
                    {humanizeEnum(invite.role)} · expires {relativeTime(invite.expiresAt)}
                  </p>
                </div>
                <Badge tone="warning">Pending</Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyLink(invite.inviteUrl)}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy link
                </Button>
                {canManage ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Revoke invitation"
                    onClick={() =>
                      revokeInvitation.mutate(invite.id, {
                        onSuccess: () => toast.success('Invitation revoked'),
                        onError: (error) => toast.error('Could not revoke', error),
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-content-muted">No pending invitations.</p>
        )}

        {canManage ? (
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 border-t border-border-subtle pt-4 lg:grid-cols-[minmax(0,1fr)_200px_140px] lg:items-end">
            <div className="min-w-0">
              <label htmlFor="invite-label" className="mb-2 block text-[12px] font-medium text-content-secondary">
                Email or GitHub handle (optional)
              </label>
              <Input
                id="invite-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="teammate@example.com"
                className="h-[48px]"
              />
            </div>
            <div>
              <label htmlFor="invite-link-role" className="mb-2 block text-[12px] font-medium text-content-secondary">
                Role
              </label>
              <RolePicker id="invite-link-role" value={role} onChange={setRole} />
            </div>
            <Button
              variant="primary"
              loading={createInvitation.isPending}
              className="h-[48px] w-full"
              onClick={() => {
                const trimmed = label.trim();
                const isEmail = trimmed.includes('@');
                createInvitation.mutate(
                  {
                    role,
                    email: isEmail ? trimmed : undefined,
                    githubUsername: !isEmail && trimmed ? trimmed : undefined,
                  },
                  {
                    onSuccess: (invite) => {
                      setLabel('');
                      void copyLink(invite.inviteUrl);
                    },
                    onError: (error) => toast.error('Could not create the invitation', error),
                  },
                );
              }}
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Create link
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function WorkspaceMembersPage() {
  const { workspaceSlug } = useParams<{ workspaceSlug: string }>();
  const { data: workspaces } = useWorkspaces();
  const workspace = workspaces?.find((item) => item.slug === workspaceSlug) ?? workspaces?.[0];
  const { data: members, isLoading } = useWorkspaceMembers(workspace?.id);
  const addMember = useAddWorkspaceMember(workspace?.id ?? '');
  const updateRole = useUpdateMemberRole(workspace?.id ?? '');
  const removeMember = useRemoveMember(workspace?.id ?? '');
  const toast = useToast();

  const [githubUsername, setGithubUsername] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('DEVELOPER');

  const canManage = workspace?.permissions.includes('MANAGE_MEMBERS') ?? false;

  return (
    <div className="members-page space-y-6">
      <PageHeader
        title="Members"
        description="View workspace access, invitations and role permissions."
      />

      <Card>
        <CardHeader
          title={workspace?.name ?? 'Workspace'}
          description={`${members?.length ?? 0} ${members?.length === 1 ? 'member' : 'members'}`}
          icon={<Users className="h-4 w-4" />}
        />
        <CardBody className="space-y-4">
          {isLoading ? (
            <SkeletonRows rows={3} />
          ) : !members || members.length === 0 ? (
            <EmptyState icon={Users} title="No members" className="py-8" />
          ) : (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle">
              {members.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                  {member.user.avatarUrl ? (
                    <img
                      src={member.user.avatarUrl}
                      loading="lazy" decoding="async" width={28} height={28}
                      alt=""
                      className="h-7 w-7 shrink-0 rounded-full border border-border-subtle"
                    />
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold">
                      {member.user.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-[8rem] flex-1">
                    <p className="truncate text-[13px] text-content-primary">{member.user.name}</p>
                    <p className="truncate text-[11px] text-content-muted">
                      @{member.user.githubUsername} · joined {relativeTime(member.joinedAt)}
                    </p>
                  </div>

                  {canManage && member.role !== 'OWNER' ? (
                    <RolePicker
                      value={member.role}
                      label={`Role for ${member.user.name}`}
                      onChange={(next) =>
                        updateRole.mutate(
                          { memberId: member.id, role: next },
                          {
                            onSuccess: () => toast.success(`${member.user.name} is now ${next}`),
                            onError: (error) => toast.error('Could not change the role', error),
                          },
                        )
                      }
                    />
                  ) : (
                    <RoleBadge role={member.role} />
                  )}

                  {canManage && member.role !== 'OWNER' ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${member.user.name}`}
                      onClick={() =>
                        removeMember.mutate(member.id, {
                          onSuccess: () => toast.success(`${member.user.name} removed`),
                          onError: (error) => toast.error('Could not remove the member', error),
                        })
                      }
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {canManage ? (
            <div className="border-t border-border-subtle mt-5 pt-7">
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 lg:grid-cols-[minmax(0,1fr)_240px_120px] lg:items-end">
                {/* Username field */}
                <div className="min-w-0">
                  <label htmlFor="invite-username" className="mb-2 block text-[12px] font-medium text-content-secondary">
                    GitHub username
                  </label>
                  <Input
                    id="invite-username"
                    value={githubUsername}
                    onChange={(event) => setGithubUsername(event.target.value)}
                    placeholder="octocat"
                    className="h-[48px] font-mono"
                  />
                </div>

                {/* Role field */}
                <div>
                  <label htmlFor="invite-role" className="mb-2 block text-[12px] font-medium text-content-secondary">
                    Role
                  </label>
                  <RolePicker id="invite-role" value={role} onChange={setRole} />
                </div>

                {/* Add button — self-aligns to end via grid items-end */}
                <Button
                  variant="primary"
                  loading={addMember.isPending}
                  disabled={!githubUsername.trim()}
                  className="h-[48px] w-full"
                  onClick={() =>
                    addMember.mutate(
                      { githubUsername: githubUsername.trim(), role },
                      {
                        onSuccess: (member) => {
                          toast.success(`${member.user.name} added as ${role}`);
                          setGithubUsername('');
                        },
                        onError: (error) => toast.error('Could not add the member', error),
                      },
                    )
                  }
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </Button>

                {/* Helper text — separate grid row, pinned under username column */}
                <p className="text-[12px] leading-relaxed text-content-muted lg:col-start-1 lg:col-end-2">
                  The person must have signed in to DeployLane at least once.
                </p>
              </div>
            </div>
          ) : (
            <InlineNotice>Only the workspace owner can change membership.</InlineNotice>
          )}
        </CardBody>
      </Card>

      {workspace ? (
        <InvitationsCard workspaceId={workspace.id} canManage={canManage} />
      ) : null}

      <Card>
        <CardHeader title="What each role can do" icon={<Shield className="h-4 w-4" />} />
        <CardBody className="space-y-4">
          {(Object.keys(ROLE_DESCRIPTIONS) as WorkspaceRole[]).map((key) => (
            <div key={key} className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-start">
              <div>
                <RoleBadge role={key} />
              </div>
              <p className="text-[13px] leading-[1.5] text-content-secondary">
                {ROLE_DESCRIPTIONS[key]}
              </p>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

const permissionCopy: Record<Permission, [string, string]> = {
  VIEW_PROJECT: ['Projects', 'view'],
  MANAGE_PROJECT: ['Projects', 'manage'],
  DELETE_PROJECT: ['Projects', 'delete'],
  DEPLOY: ['Deployments', 'deploy'],
  APPROVE_DEPLOYMENT: ['Deployments', 'approve'],
  CANCEL_DEPLOYMENT: ['Deployments', 'cancel'],
  ROLLBACK: ['Deployments', 'roll back'],
  VIEW_LOGS: ['Diagnostics', 'view logs'],
  VIEW_MONITORING: ['Diagnostics', 'view metrics'],
  VIEW_ANALYSIS: ['Diagnostics', 'view analyses'],
  USE_AI: ['Diagnostics', 'run AI analysis'],
  MANAGE_ENVIRONMENT: ['Configuration', 'manage environments'],
  MANAGE_VARIABLES: ['Configuration', 'manage variables'],
  MANAGE_MEMBERS: ['Workspace', 'manage members'],
  MANAGE_WORKSPACE: ['Workspace', 'edit settings'],
  DELETE_WORKSPACE: ['Workspace', 'delete workspace'],
};

function PermissionList({ permissions }: { permissions: Permission[] }) {
  const groups = new Map<string, string[]>();
  for (const permission of permissions) {
    const [group, action] = permissionCopy[permission] ?? ['Other', humanizeEnum(permission)];
    groups.set(group, [...(groups.get(group) ?? []), action]);
  }
  if (!groups.size) return <p className="text-sm text-content-secondary">No permissions assigned.</p>;
  const list = new Intl.ListFormat('en');
  return (
    <dl className="workspace-facts">
      {Array.from(groups, ([group, actions]) => {
        const text = list.format(actions);
        return (
          <div key={group}>
            <dt>{group}</dt>
            <dd>{text[0].toUpperCase() + text.slice(1)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function WorkspaceSettingsPage() {
  const { workspaceSlug } = useParams<{ workspaceSlug: string }>();
  const { data: workspaces, isLoading } = useWorkspaces();
  const workspace = workspaces?.find((item) => item.slug === workspaceSlug) ?? workspaces?.[0];

  if (isLoading) {
    return <SkeletonRows rows={3} />;
  }

  if (!workspace) {
    return (
      <Card>
        <EmptyState icon={GithubIcon} title="No workspace found" />
      </Card>
    );
  }

  return (
    <div className="workspace-settings">
      <PageHeader title="Workspace settings" description={workspace.name} />

      <Card>
        <CardHeader title="Details" icon={<Users aria-hidden="true" />} />
        <CardBody>
          <dl className="workspace-facts">
            <div><dt>Name</dt><dd>{workspace.name}</dd></div>
            <div><dt>Slug</dt><dd>{workspace.slug}</dd></div>
            <div><dt>Your role</dt><dd>{humanizeEnum(workspace.role)}</dd></div>
            <div><dt>Members</dt><dd>{workspace.memberCount}</dd></div>
            <div><dt>Created</dt><dd>{absoluteTime(workspace.createdAt)}</dd></div>
          </dl>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Your permissions" icon={<Shield aria-hidden="true" />} />
        <CardBody>
          <PermissionList permissions={workspace.permissions} />
        </CardBody>
      </Card>

      <NotificationChannelsSection
        workspaceId={workspace.id}
        canManage={workspace.permissions.includes('MANAGE_WORKSPACE')}
      />
    </div>
  );
}
