import { useMatch, useSearchParams } from 'react-router-dom';
import { useWorkspaces } from '@/api/platform';

export function useWorkspaceScope() {
  const { data: workspaces } = useWorkspaces();
  const [params] = useSearchParams();
  const route = useMatch('/workspaces/:slug/*');
  const slug = route?.params.slug ?? params.get('workspace');
  const selected = workspaces?.find(workspace => workspace.slug === slug);
  const current = selected ?? workspaces?.[0];
  const scope = current ? '?workspace=' + encodeURIComponent(current.slug) : '';
  return { workspaces, selected, current, scope };
}
