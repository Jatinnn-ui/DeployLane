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

/**
 * Pulls a human-readable message out of a failed response. The backend returns a JSON body with an
 * `error` field for domain errors (400), but auth/other failures may return plain text or nothing,
 * so we fall back gracefully.
 */
async function extractError(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `${fallback} (${res.status})`;
    try {
      const json = JSON.parse(text) as { error?: string; message?: string };
      return json.error || json.message || text;
    } catch {
      return text;
    }
  } catch {
    return `${fallback} (${res.status})`;
  }
}

export function useCustomDomains(projectId: string | undefined) {
  return useQuery({
    queryKey: ['customDomains', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await fetch(`${API_BASE}/projects/${projectId}/domains`);
      if (!res.ok) throw new Error('Failed to fetch custom domains');
      return res.json() as Promise<CustomDomain[]>;
    },
    enabled: !!projectId,
  });
}

export function useAddCustomDomain(projectId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (domain: string) => {
      if (!projectId) throw new Error('Project ID required');
      const res = await fetch(`${API_BASE}/projects/${projectId}/domains`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain }),
      });
      if (!res.ok) {
        const message = await extractError(res, 'Failed to add domain');
        throw new Error(message);
      }
      return res.json() as Promise<CustomDomain>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customDomains', projectId] });
    },
  });
}

export function useVerifyCustomDomain(projectId: string | undefined, domainId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!projectId || !domainId) throw new Error('Project ID and domain ID required');
      const res = await fetch(`${API_BASE}/projects/${projectId}/domains/${domainId}/verify`, {
        method: 'POST',
      });
      if (!res.ok) {
        const message = await extractError(res, 'Verification failed');
        throw new Error(message);
      }
      return res.json() as Promise<CustomDomain>;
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
      const res = await fetch(`${API_BASE}/projects/${projectId}/domains/${domainId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to revoke domain');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customDomains', projectId] });
    },
  });
}
