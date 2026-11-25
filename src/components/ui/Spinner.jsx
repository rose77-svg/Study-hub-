import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function Spinner({ size = 20, className }) {
  return <Loader2 size={size} className={cn('animate-spin text-brand-500', className)} />;
}

export function FullPageSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-ink-50">
      <Spinner size={32} />
    </div>
  );
}
