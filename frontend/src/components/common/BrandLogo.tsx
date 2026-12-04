import { Camera } from 'lucide-react';
import { Link } from 'react-router-dom';

interface BrandLogoProps {
  to?: string;
  variant?: 'dark' | 'light';
  subtitle?: string;
}

export default function BrandLogo({
  to = '/',
  variant = 'dark',
  subtitle = "Capture Life's Best Moments",
}: BrandLogoProps) {
  const titleColor = variant === 'dark' ? 'text-white' : 'text-studio-navy';
  const subtitleColor = variant === 'dark' ? 'text-slate-400' : 'text-slate-500';

  return (
    <Link to={to} className="group inline-flex min-w-0 items-center gap-2.5 sm:gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-400/40 bg-brand-500/15 text-brand-400 transition group-hover:bg-brand-500 group-hover:text-white sm:h-10 sm:w-10">
        <Camera className="h-4 w-4 sm:h-5 sm:w-5" />
      </div>
      <div className="min-w-0 leading-tight">
        <span
          className={`block truncate font-serif text-base font-bold tracking-tight sm:text-lg ${titleColor}`}
        >
          Deva <span className="text-brand-400">Photography</span>
        </span>
        {subtitle && (
          <span className={`block truncate text-[10px] font-medium sm:text-[11px] ${subtitleColor}`}>
            {subtitle}
          </span>
        )}
      </div>
    </Link>
  );
}
