import { GithubIcon } from '@/components/icons/GithubIcon';
import { Check, Coins, Copy, Gift, Layers, LogOut, Pencil, ShieldCheck, Unplug } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  useAccount,
  useAccountPlan,
  useConnectGithub,
  useCredits,
  useDisconnectGithub,
  useGithubConnection,
  useReferral,
  useUpdateReferralCode,
} from '@/api/platform';
import { Link } from 'react-router-dom';
import { ReferralShareButtons } from '@/features/account/ReferralShareButtons';
import type { CreditTransactionReason } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, MetaItem } from '@/components/ui/card';
import { InlineNotice, SkeletonRows } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/overlay';
import { PageHeader } from '@/components/ui/page';
import { useToast } from '@/components/ui/toast';
import { useAuthStore } from '@/stores/auth-store';
import { absoluteTime, formatCredits } from '@/lib/utils';

const CREDIT_REASON_LABELS: Record<CreditTransactionReason, string> = {
  SIGNUP_GRANT: 'Welcome credits',
  REFERRAL_BONUS_REFERRER: 'Referral reward',
  REFERRAL_BONUS_REFEREE: 'Referral bonus',
  DEPLOYMENT_SPEND: 'Deployment',
  REFUND: 'Refund',
  ADMIN_ADJUSTMENT: 'Adjustment',
  PLAN_ALLOWANCE: 'Plan allowance',
};

/** One usage-vs-allowance row with a progress bar. A max of 0 means unlimited. */
function QuotaRow({ label, used, max }: { label: string; used: number; max: number }) {
  const unlimited = max <= 0;
  const pct = unlimited ? 0 : Math.min(100, (used / max) * 100);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-[12.5px]">
        <span className="text-content-secondary">{label}</span>
        <span className="font-medium text-content-primary">
          {used}
          <span className="text-content-muted"> / {unlimited ? 'unlimited' : max}</span>
        </span>
      </div>
      {!unlimited ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Account details, GitHub grant state and session control. */
export function AccountPage() {
  const { data: account, isLoading } = useAccount();
  const { data: credits, isLoading: creditsLoading } = useCredits();
  const { data: referral } = useReferral();
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#referrals' && !isLoading) document.getElementById('referrals')?.scrollIntoView();
  }, [hash, isLoading, referral]);
  const { data: accountPlan } = useAccountPlan();
  const updateCode = useUpdateReferralCode();
  const { data: github } = useGithubConnection();
  const [copied, setCopied] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [codeDraft, setCodeDraft] = useState('');

  const copyReferralLink = async () => {
    if (!referral?.link) return;
    try {
      await navigator.clipboard.writeText(referral.link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy', 'Copy the link manually instead.');
    }
  };

  const saveCode = () => {
    updateCode.mutate(codeDraft, {
      onSuccess: () => {
        toast.success('Referral code updated', 'Your new link is ready to share.');
        setEditingCode(false);
      },
      onError: (error) => toast.error('Could not update code', error),
    });
  };
  const disconnect = useDisconnectGithub();
  const connectGithub = useConnectGithub();
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const toast = useToast();

  return (
    <div className="account-grid">
      <PageHeader
        title="Account"
        description="Manage your profile, plan and GitHub connection."
      />

      <Card className="account-profile">
        <CardHeader title="Profile" />
        <CardBody>
          {isLoading ? (
            <SkeletonRows rows={2} />
          ) : (
            <div className="flex items-start gap-4">
              {account?.avatarUrl ? (
                <img
                  src={account.avatarUrl}
                  alt=""
                  className="h-14 w-14 rounded-full object-cover border border-border-subtle"
                />
              ) : null}
              <dl className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetaItem label="Name" value={account?.name} />
                <MetaItem label="GitHub" value={`@${account?.githubUsername ?? ''}`} mono />
                <MetaItem label="Email" value={account?.email ?? 'not shared by GitHub'} />
                <MetaItem label="Member since" value={absoluteTime(account?.createdAt)} />
              </dl>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Plan"
          icon={<Layers className="h-4 w-4" />}
          actions={accountPlan ? <Badge tone="accent">{accountPlan.planName}</Badge> : null}
        />
        <CardBody className="space-y-4">
          <div className="flex items-center justify-end">
            <Link to="/pricing" className="text-[12.5px] font-medium text-accent hover:underline">
              View plans
            </Link>
          </div>

          {accountPlan ? (
            <div className="space-y-3">
              <QuotaRow label="Projects" used={accountPlan.projectsUsed} max={accountPlan.maxProjects} />
              <QuotaRow label="Members" used={accountPlan.membersUsed} max={accountPlan.maxMembers} />
              <QuotaRow
                label="Concurrent deployments"
                used={accountPlan.concurrentDeploymentsUsed}
                max={accountPlan.maxConcurrentDeployments}
              />
              <div className="flex items-baseline justify-between text-[12.5px]">
                <span className="text-content-secondary">Environments per project</span>
                <span className="font-medium text-content-primary">
                  {accountPlan.maxEnvironmentsPerProject > 0
                    ? `up to ${accountPlan.maxEnvironmentsPerProject}`
                    : 'unlimited'}
                </span>
              </div>
            </div>
          ) : null}

          <p className="text-[12px] leading-relaxed text-content-muted">
            You're on the free plan. Paid plans with higher limits are coming soon.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Credits"
          icon={<Coins className="h-4 w-4" />}
          actions={
            !creditsLoading ? (
              <Badge tone={credits && credits.balance > 0 ? 'success' : 'warning'}>
                {formatCredits(credits?.balance)}
              </Badge>
            ) : null
          }
        />
        <CardBody className="space-y-4">
          {creditsLoading ? (
            <SkeletonRows rows={2} />
          ) : (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold tracking-tight text-content-primary">
                  {formatCredits(credits?.balance)}
                </span>
                <span className="text-[13px] text-content-secondary">
                  ({credits?.balance ?? 0} credits)
                </span>
              </div>
              <p className="text-[12px] leading-relaxed text-content-muted">
                Each deployment costs $1.25 (125 credits), so you can run about four deployments on
                your free $5.00. Earn more through referrals, or upgrade once paid plans are available.
              </p>

              {credits && credits.recent.length > 0 ? (
                <div className="border-t border-border-subtle pt-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-content-muted">
                    Recent activity
                  </p>
                  <ul className="space-y-1.5">
                    {credits.recent.slice(0, 8).map((tx) => (
                      <li
                        key={tx.id}
                        className="flex items-center justify-between text-[12.5px]"
                      >
                        <span className="text-content-secondary">
                          {CREDIT_REASON_LABELS[tx.reason] ?? tx.reason}
                          <span className="ml-2 text-content-muted">
                            {absoluteTime(tx.createdAt)}
                          </span>
                        </span>
                        <span
                          className={
                            tx.delta >= 0
                              ? 'font-mono font-semibold text-success-foreground'
                              : 'font-mono font-semibold text-content-primary'
                          }
                        >
                          {tx.delta >= 0
                            ? `+${formatCredits(tx.delta)}`
                            : `-${formatCredits(Math.abs(tx.delta))}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </CardBody>
      </Card>

      <Card id="referrals">
        <CardHeader
          title="Refer a friend"
          icon={<Gift className="h-4 w-4" />}
          actions={
            referral ? <Badge tone="accent">{referral.rewarded} joined</Badge> : null
          }
        />
        <CardBody className="space-y-5">
          <p className="text-[12.5px] leading-relaxed text-content-secondary">
            Share your link. When a friend signs up and ships their first deploy, you both get{' '}
            <span className="font-semibold text-content-primary">$2.50</span> in free credits.
          </p>

          {/* Link + copy */}
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-[12.5px] text-content-secondary">
              {referral?.link ?? 'Loading…'}
            </code>
            <Button variant="secondary" size="sm" onClick={copyReferralLink} disabled={!referral?.link}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>

          {/* Social share */}
          {referral?.link ? <ReferralShareButtons link={referral.link} /> : null}

          {/* Custom code editor */}
          <div className="rounded-lg border border-border-subtle bg-canvas px-3.5 py-3">
            {editingCode ? (
              <div className="space-y-2">
                <Field label="Custom referral code" htmlFor="refcode" hint="3-20 letters, numbers or dashes.">
                  <Input
                    id="refcode"
                    value={codeDraft}
                    onChange={(e) => setCodeDraft(e.target.value)}
                    placeholder="your-name"
                    className="font-mono"
                    maxLength={20}
                  />
                </Field>
                <div className="flex gap-2">
                  <Button variant="primary" size="sm" onClick={saveCode} loading={updateCode.isPending}>
                    Save code
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setEditingCode(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-content-muted">
                    Your code
                  </p>
                  <p className="mt-0.5 font-mono text-[13px] text-content-primary">
                    {referral?.code ?? '—'}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCodeDraft(referral?.code ?? '');
                    setEditingCode(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Customize
                </Button>
              </div>
            )}
          </div>

          {/* Stats + milestone */}
          <div className="grid grid-cols-3 gap-3 border-t border-border-subtle pt-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-content-muted">Joined</p>
              <p className="mt-0.5 text-lg font-semibold text-content-primary">{referral?.rewarded ?? 0}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-content-muted">Pending</p>
              <p className="mt-0.5 text-lg font-semibold text-content-secondary">{referral?.pending ?? 0}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-content-muted">Earned</p>
              <p className="mt-0.5 text-lg font-semibold text-success-foreground">
                {formatCredits(referral?.creditsEarned)}
              </p>
            </div>
          </div>

          {/* Milestone progress */}
          {referral && referral.milestoneEvery > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px] text-content-muted">
                <span>
                  {referral.rewarded} / {referral.nextMilestoneAt} toward a{' '}
                  {formatCredits(referral.milestoneBonus)} milestone bonus
                </span>
                <span>
                  {referral.milestoneEvery - referral.milestoneProgress} to go
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
                <div
                  className="h-full rounded-full bg-accent transition-all"
                  style={{
                    width: `${Math.min(100, (referral.milestoneProgress / referral.milestoneEvery) * 100)}%`,
                  }}
                />
              </div>
            </div>
          ) : null}

          {/* History */}
          {referral && referral.history.length > 0 ? (
            <div className="border-t border-border-subtle pt-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-content-muted">
                Who you referred
              </p>
              <ul className="space-y-2">
                {referral.history.slice(0, 10).map((entry, i) => (
                  <li key={i} className="flex items-center gap-2.5">
                    {entry.avatarUrl ? (
                      <img src={entry.avatarUrl} loading="lazy" decoding="async" width={24} height={24} alt="" className="h-6 w-6 rounded-full border border-border-subtle" />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-[10px] font-semibold text-content-primary">
                        {entry.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="flex-1 truncate text-[12.5px] text-content-secondary">{entry.name}</span>
                    <Badge tone={entry.status === 'REWARDED' ? 'success' : 'warning'}>
                      {entry.status === 'REWARDED' ? 'rewarded' : 'pending'}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="GitHub connection"
          icon={<GithubIcon className="h-4 w-4" />}
          actions={
            github?.connected ? <Badge tone="success">connected</Badge> : <Badge tone="warning">not connected</Badge>
          }
        />
        <CardBody className="space-y-4">
          {!github?.connected ? (
            <>
              <InlineNotice tone="warning">
                GitHub is not connected. Connect it to import repositories and deploy from them.
                You can still deploy by uploading your files.
              </InlineNotice>
              <Button
                variant="primary"
                size="sm"
                loading={connectGithub.isPending}
                onClick={() => connectGithub.mutate('/account')}
              >
                <GithubIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Connect GitHub
              </Button>
            </>
          ) : (
            <>
          <dl className="grid gap-4 sm:grid-cols-2">
            <MetaItem label="Granted scopes" value={github?.scopes ?? '-'} mono />
            <MetaItem
              label="Private repositories"
              value={github?.hasRepoScope ? 'accessible' : 'not accessible'}
            />
            <MetaItem label="Last updated" value={absoluteTime(github?.connectedAt)} />
          </dl>

          {!github?.hasRepoScope ? (
            <InlineNotice tone="warning">
              The <code className="font-mono">repo</code> scope was not granted, so private repositories
              cannot be cloned. Sign out and back in to grant it.
            </InlineNotice>
          ) : (
            <InlineNotice>
              <span className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                The access token is encrypted with AES-256-GCM before it is stored and is never sent to
                your browser.
              </span>
            </InlineNotice>
          )}
            </>
          )}

          <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary" size="sm" disabled={!github?.connected}>
                  <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                  Disconnect GitHub
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Disconnect GitHub?"
                description="The stored token is deleted and every session is revoked, because DeployLane cannot clone or import anything without a grant. Existing deployments keep running."
                footer={
                  <>
                    <DialogClose asChild>
                      <Button variant="ghost" size="sm">
                        Cancel
                      </Button>
                    </DialogClose>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={disconnect.isPending}
                      onClick={() =>
                        disconnect.mutate(undefined, {
                          onSuccess: async () => {
                            toast.info('GitHub disconnected', 'Sign in again to reconnect.');
                            await logout();
                            navigate('/login', { replace: true });
                          },
                          onError: (error) => toast.error('Could not disconnect', error),
                        })
                      }
                    >
                      Disconnect
                    </Button>
                  </>
                }
              />
            </Dialog>

            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
