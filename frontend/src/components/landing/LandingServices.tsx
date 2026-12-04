import { ArrowRight, Camera } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicStudioSummary, ServiceItem } from '../../types';
import { formatLandingMoney, getServiceEditorialVisual } from './landingUtils';
import RevealOnScroll from './RevealOnScroll';

interface LandingServicesProps {
  studio: PublicStudioSummary;
  services: ServiceItem[];
  loading: boolean;
  error: boolean;
  bookNowPath: string;
}

export default function LandingServices({
  studio,
  services,
  loading,
  error,
  bookNowPath,
}: LandingServicesProps) {
  return (
    <section
      id="services"
      aria-labelledby="services-heading"
      className="scroll-mt-20 bg-luxury-cream py-20 text-luxury-obsidian lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealOnScroll>
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-luxury-obsidian/10 pb-8">
            <div className="max-w-2xl">
              <p className="landing-eyebrow">Editorial Disciplines</p>
              <h2
                id="services-heading"
                className="mt-3 font-serif text-3xl font-medium tracking-tight text-luxury-obsidian sm:text-4xl lg:text-5xl"
              >
                Photography Services
              </h2>
              <p className="mt-3 text-base leading-relaxed text-luxury-warmgray">
                Discover our active studio disciplines. Select any service to continue into the
                booking portal or request a tailored photography quotation.
              </p>
            </div>

            <Link to={bookNowPath} className="luxury-btn-dark">
              Book Now
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </RevealOnScroll>

        {loading ? (
          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="overflow-hidden border border-luxury-obsidian/10 bg-luxury-ivory"
              >
                <div className="aspect-[4/3] animate-pulse bg-luxury-obsidian/5" />
                <div className="space-y-3 p-6">
                  <div className="h-5 w-2/3 animate-pulse bg-luxury-obsidian/10" />
                  <div className="h-4 w-full animate-pulse bg-luxury-obsidian/5" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="mt-12 border border-luxury-obsidian/15 bg-luxury-ivory p-12 text-center">
            <Camera className="mx-auto h-9 w-9 text-luxury-bronze" strokeWidth={1.5} />
            <h3 className="mt-4 font-serif text-xl font-medium text-luxury-obsidian">
              Unable to Load Studio Services
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-luxury-warmgray">
              Our live service directory is temporarily unreachable. Please sign in to continue into
              your workspace or refresh the page in a moment.
            </p>
          </div>
        ) : services.length === 0 ? (
          <div className="mt-12 border border-dashed border-luxury-obsidian/20 bg-luxury-ivory p-12 text-center">
            <Camera className="mx-auto h-9 w-9 text-luxury-bronze" strokeWidth={1.5} />
            <h3 className="mt-4 font-serif text-xl font-medium text-luxury-obsidian">
              Services Updating
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-luxury-warmgray">
              Active photography services published by the studio administrator will appear here
              automatically.
            </p>
          </div>
        ) : (
          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {services.map((service, index) => {
              const visual = getServiceEditorialVisual(service.name, index);
              return (
                <RevealOnScroll key={service.id} delayMs={index * 70}>
                  <article className="group flex h-full flex-col justify-between border border-luxury-obsidian/10 bg-luxury-ivory transition duration-300 hover:border-luxury-gold">
                    <div>
                      <div className="relative aspect-[4/3] overflow-hidden bg-luxury-obsidian/5">
                        <img
                          src={visual.src}
                          alt={`${service.name} — ${visual.alt}`}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                        />
                      </div>

                      <div className="p-7">
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="font-serif text-2xl font-medium text-luxury-obsidian">
                            {service.name}
                          </h3>
                          {service.basePrice && (
                            <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.14em] text-luxury-bronze">
                              From {formatLandingMoney(service.basePrice, studio.currencyCode)}
                            </span>
                          )}
                        </div>

                        <p className="mt-3 text-sm leading-relaxed text-luxury-warmgray">
                          {service.description ||
                            'Tailored editorial coverage, composed lighting direction, and curated private gallery delivery.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-luxury-obsidian/10 px-7 py-4">
                      <Link
                        to={bookNowPath}
                        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-luxury-obsidian transition group-hover:text-luxury-bronze focus:outline-none focus-visible:underline"
                      >
                        Explore Service
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                      </Link>

                      {service.durationMinutes && (
                        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-luxury-warmgray">
                          {service.durationMinutes} min base
                        </span>
                      )}
                    </div>
                  </article>
                </RevealOnScroll>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
