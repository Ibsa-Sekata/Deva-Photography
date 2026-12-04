import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';

interface LandingHeroProps {
  studioName: string;
  bookNowPath: string;
}

export default function LandingHero({ studioName, bookNowPath }: LandingHeroProps) {
  return (
    <section
      id="hero"
      aria-label="Cinematic Studio Hero"
      className="relative isolate flex min-h-[84svh] items-end overflow-hidden bg-luxury-obsidian pb-20 pt-28 text-white sm:min-h-[88svh] sm:items-center sm:pb-24 sm:pt-32 lg:min-h-[94vh]"
    >
      {/* Responsive full-bleed photograph with mobile-aware focal framing */}
      <picture className="pointer-events-none absolute inset-0 block h-full w-full">
        <img
          src="/images/hero-cinematic.jpg"
          alt="Bride and groom standing in golden architectural sunlight"
          fetchPriority="high"
          className="h-full w-full object-cover object-[72%_20%] sm:object-[64%_25%] lg:object-center"
        />
      </picture>

      {/* Mobile: protect bottom headline over focal image; Desktop: left negative-space gradient */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-luxury-obsidian via-luxury-obsidian/70 to-luxury-obsidian/30 lg:bg-gradient-to-r lg:from-luxury-obsidian/92 lg:via-luxury-obsidian/62 lg:to-luxury-obsidian/20" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-luxury-obsidian/55 via-transparent to-luxury-obsidian/85 lg:to-transparent" />

      <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <div className="hero-stagger-1 flex items-center gap-3">
            <span className="h-px w-6 shrink-0 bg-luxury-gold sm:w-8" aria-hidden="true" />
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.24em] text-luxury-gold sm:text-[11px] sm:tracking-[0.28em]">
              {studioName}
            </p>
          </div>

          <h1 className="hero-stagger-2 luxury-hero-title mt-4 font-serif font-medium tracking-tight text-white sm:mt-6">
            Capture Life&apos;s{' '}
            <span className="italic text-luxury-gold">Most Beautiful</span> Moments
          </h1>

          <p className="hero-stagger-3 luxury-lead mt-4 max-w-lg text-white/85 sm:mt-6">
            Exceptional photography, timeless memories, and stories beautifully preserved across
            weddings, portraits, family milestones, and fine-art studio commissions.
          </p>

          <div className="hero-stagger-4 mt-8 flex flex-col items-stretch gap-3 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <Link to={bookNowPath} className="luxury-btn-gold min-h-[48px] px-7 py-3.5">
              Book Your Session
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <a href="#portfolio" className="luxury-btn-outline-light min-h-[48px] px-7 py-3.5">
              Explore Our Portfolio
            </a>
          </div>
        </div>
      </div>

      {/* Gentle Scroll Cue */}
      <a
        href="#about"
        aria-label="Scroll to About Deva Photography"
        className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.28em] text-white/70 transition hover:text-luxury-gold focus:outline-none focus-visible:text-luxury-gold sm:flex"
      >
        <span>Scroll</span>
        <ChevronDown className="h-4 w-4 text-luxury-gold animate-scroll-cue" />
      </a>
    </section>
  );
}
