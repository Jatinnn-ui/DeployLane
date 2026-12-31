import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export type NotificationProvider = 'SLACK' | 'DISCORD';

export interface NotificationChannel {
  id: string;
  provider: NotificationProvider;
  name: string;
  enabled: boolean;
  notifyOnSuccess: boolean;
  notifyOnFailure: boolean;
  notifyOnCancelled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateChannelRequest {
  provider: NotificationProvider;
  name: string;
  webhookUrl: string;
  notifyOnSuccess?: boolean;
  notifyOnFailure?: boolean;
  notifyOnCancelled?: boolean;
}

export interface UpdateChannelRequest {
  name?: string;
  webhookUrl?: string;
  enabled?: boolean;
  notifyOnSuccess?: boolean;
  notifyOnFailure?: boolean;
  notifyOnCancelled?: boolean;
}

function channelsKey(workspaceId: string) {
  return ['notificationChannels', workspaceId] as const;
}

function base(workspaceId: string) {
  return `/api/v1/workspaces/${workspaceId}/notification-channels`;
}

export function useNotificationChannels(workspaceId: string | undefined) {
  return useQuery({
    queryKey: channelsKey(workspaceId ?? 'none'),
    queryFn: () => apiClient.get<NotificationChannel[]>(base(workspaceId as string)),
    enabled: !!workspaceId,
  });
}

export function useCreateNotificationChannel(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateChannelRequest) =>
      apiClient.post<NotificationChannel>(base(workspaceId), request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: channelsKey(workspaceId) });
    },
  });
}

export function useUpdateNotificationChannel(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ channelId, patch }: { channelId: string; patch: UpdateChannelRequest }) =>
      apiClient.patch<NotificationChannel>(`${base(workspaceId)}/${channelId}`, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: channelsKey(workspaceId) });
    },
  });
}

export function useDeleteNotificationChannel(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (channelId: string) =>
      apiClient.delete<void>(`${base(workspaceId)}/${channelId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: channelsKey(workspaceId) });
    },
  });
}

export function useTestNotificationChannel(workspaceId: string) {
  return useMutation({
    mutationFn: (channelId: string) =>
      apiClient.post<{ delivered: boolean }>(`${base(workspaceId)}/${channelId}/test`),
  });
}
