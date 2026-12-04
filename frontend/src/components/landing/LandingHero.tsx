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
      aria-label="Cinematic Studio Introduction"
      className="relative isolate flex min-h-[94vh] items-center overflow-hidden bg-luxury-obsidian pt-24 pb-20 text-white"
    >
      <img
        src="/images/hero-cinematic.jpg"
        alt="Luxury wedding and editorial portrait bathed in golden architectural sunlight"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      {/* Subtle tonal shading so editorial copy reads effortlessly without muddy distortion */}
      <div className="absolute inset-0 bg-gradient-to-r from-luxury-obsidian/92 via-luxury-obsidian/65 to-luxury-obsidian/20" />
      <div className="absolute inset-0 bg-gradient-to-t from-luxury-obsidian via-transparent to-luxury-obsidian/45" />

      <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl animate-hero-fade-up">
          <div className="flex items-center gap-3">
            <span className="h-px w-8 bg-luxury-gold" aria-hidden="true" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-luxury-gold">
              {studioName}
            </p>
          </div>

          <h1 className="mt-6 font-serif text-4xl font-medium leading-[1.08] tracking-tight text-white sm:text-6xl lg:text-[4.25rem]">
            Capture Life&apos;s{' '}
            <span className="italic text-luxury-gold">Most Beautiful</span> Moments
          </h1>

          <p className="mt-6 max-w-lg text-base leading-relaxed text-white/80 sm:text-lg">
            Exceptional photography, timeless memories, and stories beautifully preserved.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link to={bookNowPath} className="luxury-btn-gold px-7 py-3.5">
              Book Your Session
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <a href="#portfolio" className="luxury-btn-outline-light px-7 py-3.5">
              Explore Our Portfolio
            </a>
          </div>
        </div>
      </div>

      {/* Minimal Scroll Indicator */}
      <a
        href="#highlights"
        aria-label="Scroll to studio highlights"
        className="absolute bottom-7 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[10px] font-medium uppercase tracking-[0.28em] text-white/65 transition hover:text-luxury-gold focus:outline-none focus-visible:text-luxury-gold"
      >
        <span>Scroll</span>
        <ChevronDown className="h-4 w-4 text-luxury-gold animate-scroll-cue" />
      </a>
    </section>
  );
}
