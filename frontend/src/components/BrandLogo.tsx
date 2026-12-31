import { useThemeStore } from '@/stores/theme-store';
import { cn } from '@/lib/utils';

export function BrandLogo({ className }: { className?: string }) {
  const theme = useThemeStore((state) => state.theme);
  return (
    <img
      src={`/landing/lane/logo-${theme}.svg`}
      className={cn('h-full w-auto', className)}
      alt="DeployLane"
    />
  );
}
