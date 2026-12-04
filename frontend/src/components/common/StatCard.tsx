import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'gold' | 'navy' | 'emerald' | 'purple';
}

const ACCENT_STYLES = {
  gold: {
    iconWrap: 'bg-brand-50 text-brand-600 border-brand-200/70',
    bar: 'from-brand-500/20 to-transparent',
  },
  navy: {
    iconWrap: 'bg-slate-100 text-studio-navy border-slate-200',
    bar: 'from-slate-500/15 to-transparent',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
    bar: 'from-emerald-500/20 to-transparent',
  },
  purple: {
    iconWrap: 'bg-purple-50 text-purple-600 border-purple-200/70',
    bar: 'from-purple-500/20 to-transparent',
  },
};

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'gold',
}: StatCardProps) {
  const styles = ACCENT_STYLES[accent];

  return (
    <div className="studio-card relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-studio-navy">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs font-medium text-slate-500">{subtitle}</p>
          )}
        </div>
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${styles.iconWrap}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r ${styles.bar}`}
      />
    </div>
  );
}
