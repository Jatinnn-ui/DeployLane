import { Copy, Loader2, Trash2, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useCustomDomains, useAddCustomDomain, useVerifyCustomDomain, useRevokeCustomDomain } from '@/hooks/useCustomDomains';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { InlineNotice } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { Input, Field } from '@/components/ui/form';

interface CustomDomainsSectionProps {
  projectId: string;
}

/** Unwraps an Error into its plain message, dropping the "Error: " prefix for a clean toast. */
function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

export function CustomDomainsSection({ projectId }: CustomDomainsSectionProps) {
  const toast = useToast();
  const [newDomain, setNewDomain] = useState('');
  const { data: domains = [], isLoading } = useCustomDomains(projectId);
  const addDomain = useAddCustomDomain(projectId);
  const verify = useVerifyCustomDomain(projectId);
  const revoke = useRevokeCustomDomain(projectId);

  const handleAddDomain = async () => {
    if (!newDomain.trim()) {
      toast.error('Domain required', 'Enter a domain name');
      return;
    }
    try {
      await addDomain.mutateAsync(newDomain.trim());
      setNewDomain('');
      toast.success('Domain added', `${newDomain} is pending verification`);
    } catch (err) {
      toast.error('Could not add domain', errorMessage(err));
    }
  };

  const handleVerify = async (domainId: string) => {
    try {
      await verify.mutateAsync(domainId);
      toast.success('Domain verified', 'Your domain is now verified');
    } catch (err) {
      toast.error('Verification failed', errorMessage(err));
    }
  };

  const handleRevoke = async (domainId: string, domain: string) => {
    if (!confirm(`Revoke ${domain}?`)) return;
    try {
      await revoke.mutateAsync(domainId);
      toast.success('Domain revoked', `${domain} has been removed`);
    } catch (err) {
      toast.error('Failed to revoke', errorMessage(err));
    }
  };

  return (
    <Card>
      <CardHeader
        title="Custom domains"
        description="Verify DNS ownership before configuring routing and HTTPS"
      />
      <CardBody className="space-y-4">
        <div className="space-y-2">
          <Field label="Add a domain" htmlFor="custom-domain">
            <div className="flex gap-2">
              <Input
                id="custom-domain"
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                placeholder="myapp.com"
                disabled={addDomain.isPending}
                onKeyDown={(e) => e.key === 'Enter' && handleAddDomain()}
              />
              <Button
                variant="primary"
                onClick={handleAddDomain}
                disabled={addDomain.isPending || !newDomain.trim()}
                loading={addDomain.isPending}
              >
                Add
              </Button>
            </div>
          </Field>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-content-secondary" />
          </div>
        ) : domains.length === 0 ? (
          <InlineNotice>No custom domains yet. Add one above to get started.</InlineNotice>
        ) : (
          <div className="space-y-3">
            {domains.map((domain) => (
              <div
                key={domain.id}
                className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-secondary p-3"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[13px] font-medium text-content-primary">
                      {domain.domain}
                    </span>
                    <span
                      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium ${
                        domain.status === 'VERIFIED'
                          ? 'bg-success-soft text-success'
                          : domain.status === 'PENDING_VERIFICATION'
                            ? 'bg-warning-soft text-warning'
                            : 'bg-error-soft text-error'
                      }`}
                    >
                      {domain.status === 'PENDING_VERIFICATION' ? 'Pending' : domain.status}
                    </span>
                  </div>

                  {domain.status === 'PENDING_VERIFICATION' && domain.verificationRecord ? (
                    <div className="mt-2 space-y-1 text-[12px] text-content-secondary">
                      <p>Add this TXT record to your DNS:</p>
                      <div className="flex items-center gap-2 rounded bg-bg-tertiary p-2 font-mono">
                        <span className="flex-1 break-all text-[11px]">
                          {domain.verificationRecord.name} = {domain.verificationRecord.value}
                        </span>
                        <button
                          onClick={() => {
                            if (domain.verificationRecord) {
                              navigator.clipboard.writeText(
                                `${domain.verificationRecord.name} = ${domain.verificationRecord.value}`
                              );
                              toast.success('Copied', 'DNS record copied to clipboard');
                            }
                          }}
                          className="p-1 hover:bg-bg-secondary"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {domain.status === 'PENDING_VERIFICATION' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleVerify(domain.id)}
                      loading={verify.isPending}
                    >
                      Verify
                    </Button>
                  ) : domain.status === 'VERIFIED' ? (
                    <CheckCircle2 className="h-5 w-5 text-success" />
                  ) : null}

                  <button
                    onClick={() => handleRevoke(domain.id, domain.domain)}
                    className="p-1 text-content-secondary hover:text-error"
                    disabled={revoke.isPending}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <InlineNotice>
          Custom domains require Traefik routing mode. Certificates are automatically generated and renewed.
        </InlineNotice>
      </CardBody>
    </Card>
  );
}
