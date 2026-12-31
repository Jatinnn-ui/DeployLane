import { apiClient } from '@/lib/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

interface CustomDomain {
  id: string;
  domain: string;
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'FAILED' | 'REVOKED';
  verifiedAt?: string;
  verificationRecord?: {
    name: string;
    type: string;
    value: string;
  };
}

const API_BASE = '/api/v1';

export function useCustomDomains(projectId: string | undefined) {
  return useQuery({
    queryKey: ['customDomains', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      return apiClient.get<CustomDomain[]>(`${API_BASE}/projects/${projectId}/domains`);
    },
    enabled: !!projectId,
  });
}

export function useAddCustomDomain(projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (domain: string) => {
      if (!projectId) throw new Error('Project ID required');
      return apiClient.post<CustomDomain>(`${API_BASE}/projects/${projectId}/domains`, { domain });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customDomains', projectId] });
    },
  });
}

export function useVerifyCustomDomain(projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (domainId: string) => {
      if (!projectId || !domainId) throw new Error('Project ID and domain ID required');
      return apiClient.post<CustomDomain>(`${API_BASE}/projects/${projectId}/domains/${domainId}/verify`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customDomains', projectId] });
    },
  });
}

export function useRevokeCustomDomain(projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (domainId: string) => {
      if (!projectId) throw new Error('Project ID required');
      return apiClient.delete<void>(`${API_BASE}/projects/${projectId}/domains/${domainId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customDomains', projectId] });
    },
  });
}
