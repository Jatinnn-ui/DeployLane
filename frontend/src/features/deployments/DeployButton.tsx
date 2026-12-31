import { Mail, Rocket } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCreateDeployment } from '@/api/deployments';
import { useCredits } from '@/api/platform';
import { MetalButton } from '@/components/ui/MetalButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, Tooltip } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api-client';
import { formatCredits } from '@/lib/utils';
import type { Project } from '@/types/api';

/** Where users are sent to ask for more credits while paid plans are not yet live. */
const CREDITS_CONTACT_EMAIL = 'contact.deploylane@gmail.com';
/** One deployment costs 125 credits ($1.25). */
const DEPLOYMENT_COST = 125;

/**
 * The primary action of the whole product.
 *
 * Enforces the same rules the backend does - permission, project status, configuration completeness - but
 * as a disabled button with an explanation rather than letting the user discover a 409 the hard way. The
 * backend remains the authority; this is purely so the UI does not lie about what is possible.
 */
export function DeployButton({
  project,
  environmentId,
  size = 'sm',
}: {
  project: Project;
  environmentId?: string;
  size?: 'sm' | 'md';
}) {
  const deploy = useCreateDeployment(project.id);
  const navigate = useNavigate();
  const toast = useToast();
  const { data: credits } = useCredits();
  const [outOfCredits, setOutOfCredits] = useState(false);

  const canDeploy = project.permissions.includes('DEPLOY');
  const blockedReason = !canDeploy
    ? 'Your workspace role does not allow deploying'
    : project.status === 'ARCHIVED'
      ? 'This project is archived'
      : project.status === 'PAUSED'
        ? 'This project is paused'
        : !project.framework
          ? 'Set a framework in project settings first'
          : !project.buildConfig.port
            ? 'Set the application port in project settings first'
            : project.environments.length === 0
              ? 'This project has no environment to deploy to'
              : null;

  const handleDeploy = () => {
    deploy.mutate(environmentId ? { environmentId } : undefined, {
      onSuccess: (deployment) => {
        toast.success(
          `Deployment #${deployment.deploymentNumber} queued`,
          'Following the build live.',
        );
        navigate(`/deployments/${deployment.id}`);
      },
      onError: (error) => {
        // Running out of credits is not a failure to apologise for in a toast - it is a wall the
        // user needs a clear way past. Show a dedicated dialog pointing them at the team.
        if (error instanceof ApiError && error.code === 'INSUFFICIENT_CREDITS') {
          setOutOfCredits(true);
          return;
        }
        toast.error('Could not start the deployment', error);
      },
    });
  };

  return (
    <>
      <Tooltip content={blockedReason}>
        <span>
          <MetalButton
            size={size}
            onClick={handleDeploy}
            loading={deploy.isPending}
            disabled={Boolean(blockedReason)}
          >
            {!deploy.isPending ? <Rocket className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            Deploy
          </MetalButton>
        </span>
      </Tooltip>

      <Dialog open={outOfCredits} onOpenChange={setOutOfCredits}>
        <DialogContent
          title="Not enough credits to deploy"
          description="Paid plans aren't live yet. To get more credits right now, reach out and we'll top up your account - usually within a few hours."
          footer={
            <>
              <DialogClose asChild>
                <Button variant="ghost" size="sm">
                  Maybe later
                </Button>
              </DialogClose>
              <a
                href={`mailto:${CREDITS_CONTACT_EMAIL}?subject=${encodeURIComponent(
                  'DeployLane - credit top-up request',
                )}&body=${encodeURIComponent(
                  `Hi team,\n\nI'd like more credits for my DeployLane account (${
                    project.name
                  }). My current balance is ${formatCredits(credits?.balance)}.\n\nThanks!`,
                )}`}
              >
                <Button variant="primary" size="sm">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Contact our team
                </Button>
              </a>
            </>
          }
        >
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-canvas px-4 py-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-content-muted">
                Your balance
              </p>
              <p className="mt-0.5 text-lg font-semibold text-content-primary">
                {formatCredits(credits?.balance)}
              </p>
            </div>
            <div className="text-content-muted" aria-hidden="true">
              →
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium uppercase tracking-wide text-content-muted">
                One deploy
              </p>
              <p className="mt-0.5 text-lg font-semibold text-content-primary">
                {formatCredits(DEPLOYMENT_COST)}
              </p>
            </div>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-content-muted">
            Tip: you can also earn credits by referring friends once referrals are enabled.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
