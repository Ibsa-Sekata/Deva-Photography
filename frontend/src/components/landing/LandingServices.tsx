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
      className="luxury-section-pad scroll-mt-20 bg-luxury-cream text-luxury-obsidian"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealOnScroll>
          <div className="flex flex-col gap-5 border-b border-luxury-obsidian/10 pb-8 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="landing-eyebrow">Editorial Disciplines</p>
              <h2
                id="services-heading"
                className="luxury-section-title mt-3 font-serif font-medium tracking-tight text-luxury-obsidian"
              >
                Photography Services
              </h2>
              <p className="luxury-lead mt-3 text-luxury-warmgray">
                Discover our active studio disciplines. Select any service to continue into the
                booking portal or request a tailored photography quotation.
              </p>
            </div>

            <Link to={bookNowPath} className="luxury-btn-dark min-h-[46px] self-start sm:self-auto">
              Book Now
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </RevealOnScroll>

        {loading ? (
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:mt-12 lg:grid-cols-3 lg:gap-8">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="overflow-hidden border border-luxury-obsidian/10 bg-luxury-ivory"
              >
                <div className="aspect-[4/5] animate-pulse bg-luxury-obsidian/5 sm:aspect-[4/3]" />
                <div className="space-y-3 p-6">
                  <div className="h-5 w-2/3 animate-pulse bg-luxury-obsidian/10" />
                  <div className="h-4 w-full animate-pulse bg-luxury-obsidian/5" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="mt-10 border border-luxury-obsidian/15 bg-luxury-ivory p-8 text-center sm:p-12">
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
          <div className="mt-10 border border-dashed border-luxury-obsidian/20 bg-luxury-ivory p-8 text-center sm:p-12">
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
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:mt-12 lg:grid-cols-3 lg:gap-8">
            {services.map((service, index) => {
              const visual = getServiceEditorialVisual(service.name, index);
              return (
                <RevealOnScroll key={service.id} delayMs={index * 70} className="min-w-0">
                  <article className="group flex h-full flex-col justify-between overflow-hidden border border-luxury-obsidian/10 bg-luxury-ivory transition duration-300 hover:border-luxury-gold">
                    <div className="min-w-0">
                      <div className="relative aspect-[4/5] overflow-hidden bg-luxury-obsidian/5 sm:aspect-[4/3]">
                        <img
                          src={visual.src}
                          alt={`${service.name} — ${visual.alt}`}
                          loading="lazy"
                          className={`h-full w-full object-cover ${visual.objectPosition} transition-transform duration-700 ease-out group-hover:scale-[1.05]`}
                        />
                      </div>

                      <div className="p-5 sm:p-7">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="min-w-0 break-words font-serif text-xl font-medium text-luxury-obsidian sm:text-2xl">
                            {service.name}
                          </h3>
                          {service.basePrice && (
                            <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.12em] text-luxury-bronze">
                              From {formatLandingMoney(service.basePrice, studio.currencyCode)}
                            </span>
                          )}
                        </div>

                        <p className="mt-3 break-words text-sm leading-relaxed text-luxury-warmgray">
                          {service.description ||
                            'Tailored editorial coverage, composed lighting direction, and curated private gallery delivery.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-luxury-obsidian/10 px-5 py-4 sm:px-7">
                      <Link
                        to={bookNowPath}
                        className="inline-flex min-h-[36px] items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-luxury-obsidian transition group-hover:text-luxury-bronze focus:outline-none focus-visible:underline"
                      >
                        Explore Service
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                      </Link>

                      {service.durationMinutes && (
                        <span className="shrink-0 text-[11px] font-medium uppercase tracking-[0.12em] text-luxury-warmgray">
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
