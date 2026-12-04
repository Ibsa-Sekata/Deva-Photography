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
    <Link to={to} className="inline-flex items-center gap-3 group">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/15 border border-brand-400/40 text-brand-400 transition group-hover:bg-brand-500 group-hover:text-white">
        <Camera className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <span className={`block font-serif text-lg font-bold tracking-tight ${titleColor}`}>
          Deva <span className="text-brand-400">Photography</span>
        </span>
        {subtitle && (
          <span className={`block text-[11px] font-medium ${subtitleColor}`}>
            {subtitle}
          </span>
        )}
      </div>
    </Link>
  );
}
