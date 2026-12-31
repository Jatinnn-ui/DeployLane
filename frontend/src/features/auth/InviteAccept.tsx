import { BrandLogo } from '@/components/BrandLogo';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAcceptInvitation, useInvitePreview } from '@/api/platform';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState, Spinner } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useAuthStore } from '@/stores/auth-store';
import { humanizeEnum } from '@/lib/utils';
import { ApiError } from '@/lib/api-client';
import { Users } from 'lucide-react';

const STORAGE_KEY = 'deploylane.invite';

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

/**
 * Handles the invite link `/invite/:token`. If the visitor is not signed in, we stash the token and
 * send them to login; after they return the token is read back and they can accept. The accept call
 * is authenticated and single-use on the server.
 */
export function InviteAccept() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const status = useAuthStore((state) => state.status);
  const accept = useAcceptInvitation();
  const [joined, setJoined] = useState(false);

  // Preserve the token across an OAuth round-trip, like referral codes.
  useEffect(() => {
    if (token) {
      try {
        sessionStorage.setItem(STORAGE_KEY, token);
      } catch {
        /* ignore private-mode storage errors */
      }
    }
  }, [token]);

  const { data: preview, isLoading, isError } = useInvitePreview(
    status === 'authenticated' ? token : undefined,
  );

  if (status === 'loading') {
    return <CenteredSpinner />;
  }

  if (status === 'anonymous') {
    return (
      <CenteredCard title="Workspace invitation">
        <p className="text-[13px] text-content-secondary">
          Sign in to check this invitation before joining the workspace.
        </p>
        <Button variant="primary" className="mt-4 w-full" onClick={() => navigate('/login')}>
          Sign in to continue
        </Button>
      </CenteredCard>
    );
  }

  if (isLoading) {
    return <CenteredSpinner />;
  }

  if (isError || !preview) {
    return (
      <CenteredCard title="Invitation not found">
        <EmptyState
          icon={Users}
          title="This invite link is invalid"
          description="It may have been mistyped. Ask the workspace owner for a fresh link."
          className="py-6"
        />
      </CenteredCard>
    );
  }

  if (joined) {
    return (
      <CenteredCard title="You're in">
        <p className="text-[13px] text-content-secondary">
          You've joined {preview.workspaceName} as {humanizeEnum(preview.role)}.
        </p>
        <Button variant="primary" className="mt-4 w-full" onClick={() => navigate('/dashboard')}>
          Go to dashboard
        </Button>
      </CenteredCard>
    );
  }

  if (!preview.acceptable) {
    const reason =
      preview.status === 'EXPIRED'
        ? 'This invitation has expired.'
        : preview.status === 'REVOKED'
          ? 'This invitation was revoked.'
          : preview.status === 'ACCEPTED'
            ? 'This invitation has already been used.'
            : 'This invitation can no longer be accepted.';
    return (
      <CenteredCard title="Invitation unavailable">
        <p className="text-[13px] text-content-secondary">{reason}</p>
        <Button variant="secondary" className="mt-4 w-full" onClick={() => navigate('/dashboard')}>
          Back to dashboard
        </Button>
      </CenteredCard>
    );
  }

  return (
    <CenteredCard title={`Join ${preview.workspaceName}`}>
      <p className="text-[13px] text-content-secondary">
        You've been invited to join <span className="font-medium">{preview.workspaceName}</span> as{' '}
        <span className="font-medium">{humanizeEnum(preview.role)}</span>.
      </p>
      <Button
        variant="primary"
        className="mt-4 w-full"
        loading={accept.isPending}
        onClick={() =>
          accept.mutate(token as string, {
            onSuccess: () => {
              try {
                sessionStorage.removeItem(STORAGE_KEY);
              } catch {
                /* ignore */
              }
              setJoined(true);
            },
            onError: (error) => toast.error('Could not accept the invitation', errorMessage(error)),
          })
        }
      >
        Accept invitation
      </Button>
    </CenteredCard>
  );
}

function CenteredCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="brand-screen flex min-h-screen flex-col items-center justify-center gap-7 px-4">
      <BrandLogo className="h-9" />
      <Card className="w-full max-w-md">
        <CardHeader title={title} icon={<Users className="h-4 w-4" />} />
        <CardBody>{children}</CardBody>
      </Card>
    </div>
  );
}

function CenteredSpinner() {
  return (
    <div className="brand-screen flex min-h-screen items-center justify-center">
      <Spinner />
    </div>
  );
}
