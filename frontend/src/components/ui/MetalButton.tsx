import { type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { mountMetal } from '@/features/landing/hero-metal';
import '@/features/landing/metal.css';

function mountFinish(button: HTMLButtonElement | null) {
  if (button) return mountMetal(button, matchMedia('(prefers-reduced-motion: reduce)'));
}

export function MetalButton({
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, 'ref' | 'variant' | 'className'>) {
  return (
    <Button {...props} ref={mountFinish} variant="primary" className="metal-fill">
      <canvas aria-hidden="true" />
      {children}
    </Button>
  );
}
