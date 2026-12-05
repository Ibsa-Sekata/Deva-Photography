import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicStudioSummary } from '../../types';
import RevealOnScroll from './RevealOnScroll';

interface LandingAboutProps {
  studio: PublicStudioSummary;
  bookNowPath: string;
}

export default function LandingAbout({ studio, bookNowPath }: LandingAboutProps) {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="luxury-section-pad scroll-mt-20 bg-luxury-ivory text-luxury-obsidian"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 md:grid-cols-12 md:gap-12 lg:gap-16">
          {/* Responsive Editorial Collage: full-width + 2-up on mobile; 7:5 asymmetric split sm+ */}
          <RevealOnScroll variant="image-reveal" className="min-w-0 md:col-span-6">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12 sm:gap-4">
              <div className="overflow-hidden rounded-[24px] border border-luxury-obsidian/10 transition-[border-color,box-shadow] duration-300 hover:border-luxury-gold/75 hover:shadow-[0_14px_34px_-12px_rgba(21,21,21,0.12)] sm:col-span-7">
                <img
                  src="/images/portfolio-atelier.jpg"
                  alt="Sunlit photography atelier at Deva Photography with cream linen backdrops"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover object-center transition-transform duration-700 ease-out hover:scale-[1.04] sm:aspect-[3/4] sm:h-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:col-span-5 sm:flex sm:flex-col sm:gap-4 sm:pt-8">
                <div className="overflow-hidden rounded-[24px] border border-luxury-obsidian/10 transition-[border-color,box-shadow] duration-300 hover:border-luxury-gold/75 hover:shadow-[0_14px_34px_-12px_rgba(21,21,21,0.12)]">
                  <img
                    src="/images/auth-studio.jpg"
                    alt="Warm architectural studio portrait setting"
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/5] w-full object-cover object-[center_22%] transition-transform duration-700 ease-out hover:scale-[1.04]"
                  />
                </div>
                <div className="overflow-hidden rounded-[24px] border border-luxury-obsidian/10 transition-[border-color,box-shadow] duration-300 hover:border-luxury-gold/75 hover:shadow-[0_14px_34px_-12px_rgba(21,21,21,0.12)]">
                  <img
                    src="/images/camera-accent.jpg"
                    alt="Medium-format lens craftsmanship inside the studio"
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/5] w-full object-cover object-center transition-transform duration-700 ease-out hover:scale-[1.05] sm:aspect-[4/3]"
                  />
                </div>
              </div>
            </div>
          </RevealOnScroll>

          {/* Studio Storytelling */}
          <RevealOnScroll delayMs={120} className="min-w-0 md:col-span-6">
            <p className="landing-eyebrow">About {studio.studioName}</p>
            <h2
              id="about-heading"
              className="luxury-section-title mt-3 font-serif font-medium tracking-tight text-luxury-obsidian"
            >
              Every Photograph{' '}
              <span className="italic text-luxury-bronze">Tells a Story.</span>
            </h2>

            <blockquote className="mt-5 border-l-2 border-luxury-gold pl-4 font-serif text-base italic leading-relaxed text-luxury-charcoal sm:mt-6 sm:pl-5 sm:text-lg">
              &ldquo;We craft quiet, expressive imagery shaped by natural light, intentional pacing,
              and deep respect for authentic human presence.&rdquo;
            </blockquote>

            <p className="luxury-lead mt-5 text-luxury-warmgray sm:mt-6">
              At {studio.studioName}, our work blends cinematic daylight storytelling with timeless
              studio craftsmanship. Whether documenting an intimate wedding ceremony, composing a
              sculpted portrait, celebrating a family gathering, or honoring a graduation milestone,
              every commission receives calm artistic direction.
            </p>

            <p className="mt-4 text-sm leading-relaxed text-luxury-warmgray sm:text-base">
              From your initial session request through color-calibrated post-production and{' '}
              {studio.includedRevisionRounds} included revision{' '}
              {studio.includedRevisionRounds === 1 ? 'round' : 'rounds'}, every gallery is curated
              and delivered privately so your photographs endure as personal heirlooms.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-luxury-obsidian/10 pt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-luxury-charcoal sm:gap-x-5">
              <span>Weddings</span>
              <span className="text-luxury-gold" aria-hidden="true">·</span>
              <span>Portraits</span>
              <span className="text-luxury-gold" aria-hidden="true">·</span>
              <span>Family</span>
              <span className="text-luxury-gold" aria-hidden="true">·</span>
              <span>Graduation</span>
              <span className="text-luxury-gold" aria-hidden="true">·</span>
              <span>Events</span>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <Link to={bookNowPath} className="luxury-btn-dark min-h-[46px]">
                Book Your Session
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a href="#portfolio" className="luxury-btn-outline-dark min-h-[46px]">
                Explore Portfolio
              </a>
            </div>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
