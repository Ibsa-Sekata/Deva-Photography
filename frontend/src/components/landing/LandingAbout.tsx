import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicStudioSummary } from '../../types';

interface LandingAboutProps {
  studio: PublicStudioSummary;
  bookNowPath: string;
}

export default function LandingAbout({ studio, bookNowPath }: LandingAboutProps) {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="bg-luxury-ivory py-20 text-luxury-obsidian lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Editorial Visual Split */}
          <div className="relative lg:col-span-6">
            <div className="relative mr-6 overflow-hidden border border-luxury-obsidian/10 sm:mr-14">
              <img
                src="/images/portfolio-classic-bw.jpg"
                alt="Monochrome fine-art portrait study from Deva Photography Studio"
                loading="lazy"
                className="aspect-[4/5] w-full object-cover"
              />
            </div>

            <div className="absolute -bottom-6 right-0 w-44 overflow-hidden border-2 border-luxury-ivory bg-luxury-obsidian shadow-lg sm:w-56">
              <img
                src="/images/camera-accent.jpg"
                alt="Medium-format lens craftsmanship inside the studio"
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>

          {/* Storytelling Narrative */}
          <div className="pt-4 lg:col-span-6 lg:pt-0">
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
              and a deep respect for authentic human presence.&rdquo;
            </blockquote>

            <p className="mt-6 text-base leading-relaxed text-luxury-warmgray">
              At {studio.studioName}, our work blends cinematic storytelling with classical
              compositional restraint. Whether documenting an intimate wedding ceremony, composing a
              sculpted monochrome studio portrait, or guiding an evening celebration, every session is
              approached with editorial care.
            </p>

            <p className="mt-4 text-base leading-relaxed text-luxury-warmgray">
              From your initial creative consultation through color-calibrated finishing and{' '}
              {studio.includedRevisionRounds} included revision{' '}
              {studio.includedRevisionRounds === 1 ? 'round' : 'rounds'}, each gallery is curated for
              permanence—delivered privately so your photographs remain timeless family and brand
              heirlooms.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link to={bookNowPath} className="luxury-btn-dark">
                Plan Your Shoot
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a href="#process" className="luxury-btn-outline-dark">
                Our Craft &amp; Process
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
