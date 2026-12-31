import { Bell } from 'lucide-react';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  useCreateNotificationChannel,
  useDeleteNotificationChannel,
  useNotificationChannels,
  useTestNotificationChannel,
  useUpdateNotificationChannel,
  type NotificationProvider,
} from '@/api/notificationChannels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/feedback';
import { MetalButton } from '@/components/ui/MetalButton';
import { Field, Input, Select, Switch } from '@/components/ui/form';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api-client';

/** Pulls a clean message out of a thrown error for a toast. */
function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

const WEBHOOK_HINT: Record<NotificationProvider, string> = {
  SLACK: 'Slack: create an Incoming Webhook and paste its https://hooks.slack.com/... URL',
  DISCORD: 'Discord: Server Settings > Integrations > Webhooks, then copy the webhook URL',
};

interface NotificationChannelsSectionProps {
  workspaceId: string;
  canManage: boolean;
}

export function NotificationChannelsSection({
  workspaceId,
  canManage,
}: NotificationChannelsSectionProps) {
  const toast = useToast();
  const { data: channels, isLoading } = useNotificationChannels(workspaceId);
  const createChannel = useCreateNotificationChannel(workspaceId);
  const updateChannel = useUpdateNotificationChannel(workspaceId);
  const deleteChannel = useDeleteNotificationChannel(workspaceId);
  const testChannel = useTestNotificationChannel(workspaceId);

  const [provider, setProvider] = useState<NotificationProvider>('SLACK');
  const [name, setName] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');

  const handleCreate = async () => {
    if (!name.trim() || !webhookUrl.trim()) {
      toast.error('Missing details', 'Enter a name and the webhook URL');
      return;
    }
    try {
      await createChannel.mutateAsync({ provider, name: name.trim(), webhookUrl: webhookUrl.trim() });
      setName('');
      setWebhookUrl('');
      toast.success('Channel added', `${name} will be notified of deployments`);
    } catch (err) {
      toast.error('Could not add channel', errorMessage(err));
    }
  };

  const handleTest = async (channelId: string, channelName: string) => {
    try {
      const result = await testChannel.mutateAsync(channelId);
      if (result.delivered) {
        toast.success('Test sent', `Check ${channelName} for the message`);
      } else {
        toast.error('Test failed', 'The webhook did not accept the message. Check the URL.');
      }
    } catch (err) {
      toast.error('Test failed', errorMessage(err));
    }
  };

  const handleToggle = async (
    channelId: string,
    patch: { enabled?: boolean; notifyOnSuccess?: boolean; notifyOnFailure?: boolean; notifyOnCancelled?: boolean },
  ) => {
    try {
      await updateChannel.mutateAsync({ channelId, patch });
    } catch (err) {
      toast.error('Could not update', errorMessage(err));
    }
  };

  const handleDelete = async (channelId: string, channelName: string) => {
    if (!confirm(`Remove ${channelName}?`)) return;
    try {
      await deleteChannel.mutateAsync(channelId);
      toast.success('Channel removed', `${channelName} will no longer be notified`);
    } catch (err) {
      toast.error('Could not remove', errorMessage(err));
    }
  };

  return (
    <Card>
      <CardHeader
        icon={<Bell size={16} />} title="Deployment notifications"
        description="Send deployment results to Slack or Discord."
      />
      <CardBody className="space-y-5">
        {isLoading ? (
          <SkeletonRows rows={2} />
        ) : (
          <>
            {channels && channels.length > 0 ? (
              <ul className="space-y-2">
                {channels.map((channel) => (
                  <li
                    key={channel.id}
                    className="rounded-lg border border-border-subtle p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-content-secondary">
                        {channel.provider === 'SLACK' ? 'Slack' : 'Discord'}
                      </span>
                      <span className="text-[14px] font-medium text-content-primary">
                        {channel.name}
                      </span>
                      {!channel.enabled ? <Badge tone="warning">Disabled</Badge> : null}
                      {canManage ? (
                        <div className="ml-auto flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleTest(channel.id, channel.name)}
                            loading={testChannel.isPending}
                          >
                            Test
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(channel.id, channel.name)}
                            aria-label={`Remove ${channel.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                    {canManage ? (
                      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                        <Switch
                          id={`${channel.id}-enabled`}
                          label="Enabled"
                          checked={channel.enabled}
                          onCheckedChange={(v) => handleToggle(channel.id, { enabled: v })}
                        />
                        <Switch
                          id={`${channel.id}-success`}
                          label="On success"
                          checked={channel.notifyOnSuccess}
                          onCheckedChange={(v) => handleToggle(channel.id, { notifyOnSuccess: v })}
                        />
                        <Switch
                          id={`${channel.id}-failure`}
                          label="On failure"
                          checked={channel.notifyOnFailure}
                          onCheckedChange={(v) => handleToggle(channel.id, { notifyOnFailure: v })}
                        />
                        <Switch
                          id={`${channel.id}-cancelled`}
                          label="On cancelled"
                          checked={channel.notifyOnCancelled}
                          onCheckedChange={(v) => handleToggle(channel.id, { notifyOnCancelled: v })}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-content-secondary">No notification channels connected.</p>
            )}

            {canManage ? (
              <div className="space-y-3 border-t border-border-subtle pt-4">
                <div className="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
                  <Field label="Provider" htmlFor="channel-provider">
                    <Select
                      id="channel-provider"
                      value={provider}
                      onChange={(e) => setProvider(e.target.value as NotificationProvider)}
                    >
                      <option value="SLACK">Slack</option>
                      <option value="DISCORD">Discord</option>
                    </Select>
                  </Field>
                  <Field label="Name" htmlFor="channel-name" hint="A label so you can tell channels apart">
                    <Input
                      id="channel-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Team Slack"
                    />
                  </Field>
                </div>
                <Field label="Webhook URL" htmlFor="channel-url" hint={WEBHOOK_HINT[provider]}>
                  <Input
                    id="channel-url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="max-w-lg text-[13px] text-content-secondary">
                    Webhook URLs are encrypted and hidden after saving. To change a URL, add a new channel.
                  </p>
                  <MetalButton onClick={handleCreate} loading={createChannel.isPending}>
                    Add channel
                  </MetalButton>
                </div>
              </div>
            ) : null}
          </>
        )}
      </CardBody>
    </Card>
  );
}
