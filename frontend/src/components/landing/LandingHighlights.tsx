import { Award, Camera, Heart, Sparkles } from 'lucide-react';
import type { PublicLandingMetrics } from '../../types';

interface LandingHighlightsProps {
  metrics: PublicLandingMetrics;
}

const PILLARS = [
  {
    title: 'Professional Photography',
    description: 'Editorial lighting, medium-format precision, and calm on-set direction.',
    icon: Camera,
  },
  {
    title: 'Creative Excellence',
    description: 'Curated compositions balanced across natural daylight and studio drama.',
    icon: Award,
  },
  {
    title: 'Timeless Memories',
    description: 'Refined color grading and enduring tones meant to age with quiet grace.',
    icon: Sparkles,
  },
  {
    title: 'Personalized Experience',
    description: 'Tailored quotations, dedicated studio planning, and private client galleries.',
    icon: Heart,
  },
];

export default function LandingHighlights({ metrics }: LandingHighlightsProps) {
  const showGenuineSummary =
    metrics.activeServicesCount > 0 ||
    metrics.activePackagesCount > 0 ||
    (metrics.visibleTestimonialsCount > 0 && metrics.averageRating !== null);

  return (
    <section
      id="highlights"
      aria-label="Studio Highlights"
      className="border-y border-white/10 bg-luxury-charcoal text-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-white/10">
          {PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className={`${idx > 0 ? 'lg:pl-8' : ''} ${idx < PILLARS.length - 1 ? 'lg:pr-8' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0 text-luxury-gold" strokeWidth={1.6} />
                  <h2 className="font-serif text-lg font-medium text-white">{pillar.title}</h2>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-luxury-warmgray">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>

        {showGenuineSummary && (
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 border-t border-white/10 pt-6 text-xs uppercase tracking-[0.2em] text-luxury-warmgray">
            {metrics.activeServicesCount > 0 && (
              <span>
                <strong className="font-semibold text-white">{metrics.activeServicesCount}</strong>{' '}
                Active Disciplines
              </span>
            )}
            {metrics.activePackagesCount > 0 && (
              <span>
                <strong className="font-semibold text-white">{metrics.activePackagesCount}</strong>{' '}
                Curated Packages
              </span>
            )}
            {metrics.visibleTestimonialsCount > 0 && metrics.averageRating !== null && (
              <span>
                <strong className="font-semibold text-luxury-gold">
                  {metrics.averageRating.toFixed(1)} / 5
                </strong>{' '}
                Client Rating ({metrics.visibleTestimonialsCount})
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
