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
      className="scroll-mt-20 bg-luxury-ivory py-20 text-luxury-obsidian lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Multi-Frame Editorial Photography Split */}
          <RevealOnScroll variant="image-reveal" className="relative lg:col-span-6">
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-7 overflow-hidden border border-luxury-obsidian/10">
                <img
                  src="/images/portfolio-atelier.jpg"
                  alt="Sunlit photography atelier at Deva Photography with cream linen backdrops"
                  loading="lazy"
                  className="aspect-[3/4] h-full w-full object-cover transition-transform duration-700 ease-out hover:scale-[1.04]"
                />
              </div>

              <div className="col-span-5 flex flex-col gap-4 pt-8">
                <div className="overflow-hidden border border-luxury-obsidian/10">
                  <img
                    src="/images/auth-studio.jpg"
                    alt="Warm architectural studio portrait setting"
                    loading="lazy"
                    className="aspect-[4/5] w-full object-cover transition-transform duration-700 ease-out hover:scale-[1.04]"
                  />
                </div>
                <div className="overflow-hidden border border-luxury-obsidian/10">
                  <img
                    src="/images/camera-accent.jpg"
                    alt="Medium-format lens craftsmanship inside the studio"
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover transition-transform duration-700 ease-out hover:scale-[1.05]"
                  />
                </div>
              </div>
            </div>
          </RevealOnScroll>

          {/* Studio Storytelling */}
          <RevealOnScroll delayMs={120} className="lg:col-span-6">
            <p className="landing-eyebrow">About {studio.studioName}</p>
            <h2
              id="about-heading"
              className="mt-3 font-serif text-3xl font-medium leading-tight tracking-tight text-luxury-obsidian sm:text-4xl lg:text-5xl"
            >
              Every Photograph{' '}
              <span className="italic text-luxury-bronze">Tells a Story.</span>
            </h2>

            <blockquote className="mt-6 border-l-2 border-luxury-gold pl-5 font-serif text-lg italic leading-relaxed text-luxury-charcoal">
              &ldquo;We craft quiet, expressive imagery shaped by natural light, intentional pacing,
              and deep respect for authentic human presence.&rdquo;
            </blockquote>

            <p className="mt-6 text-base leading-relaxed text-luxury-warmgray">
              At {studio.studioName}, our work blends cinematic daylight storytelling with timeless
              studio craftsmanship. Whether documenting an intimate wedding ceremony, composing a
              sculpted portrait, celebrating a family gathering, or honoring a graduation milestone,
              every commission receives calm artistic direction.
            </p>

            <p className="mt-4 text-base leading-relaxed text-luxury-warmgray">
              From your initial session request through color-calibrated post-production and{' '}
              {studio.includedRevisionRounds} included revision{' '}
              {studio.includedRevisionRounds === 1 ? 'round' : 'rounds'}, every gallery is curated
              and delivered privately so your photographs endure as personal heirlooms.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-luxury-obsidian/10 pt-6 text-[11px] font-semibold uppercase tracking-[0.2em] text-luxury-charcoal">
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

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to={bookNowPath} className="luxury-btn-dark">
                Book Your Session
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a href="#portfolio" className="luxury-btn-outline-dark">
                Explore Portfolio
              </a>
            </div>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
