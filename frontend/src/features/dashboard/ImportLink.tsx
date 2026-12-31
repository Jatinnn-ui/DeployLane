import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import '../landing/metal.css';
import { mountMetal } from '../landing/hero-metal';

function mountImportFinish(link: HTMLAnchorElement | null) {
  if (link) return mountMetal(link, matchMedia('(prefers-reduced-motion: reduce)'));
}

export function ImportLink({ scope }: { scope: string }) {
  return (
    <Link className="primary metal-fill" ref={mountImportFinish} to={'/projects/import' + scope}>
      <canvas aria-hidden="true" />
      <Plus className="ic" />
      Import repository
    </Link>
  );
}
