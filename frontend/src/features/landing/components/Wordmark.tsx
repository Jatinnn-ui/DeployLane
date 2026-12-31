import { BrandLogo } from '@/components/BrandLogo';
import { cn } from '@/lib/utils';

export function Wordmark({
  className,
  textClass = 'text-[16.5px]',
}: {
  className?: string;
  textClass?: string;
}) {
  return (
    <span className={cn('inline-flex shrink-0', textClass, className)}>
      <BrandLogo className="h-[1.45em]" />
    </span>
  );
}
