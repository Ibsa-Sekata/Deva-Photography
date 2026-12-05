import { useEffect, useState } from 'react';
import { ArrowRight, Camera, Check, Clock, Images, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicStudioSummary, ServiceItem, User } from '../../types';
import { formatLandingMoney, getServiceEditorialVisual } from './landingUtils';
import RevealOnScroll from './RevealOnScroll';

interface LandingServicesProps {
  studio: PublicStudioSummary;
  services: ServiceItem[];
  loading: boolean;
  error: boolean;
  user: User | null;
  dashboardPath: string;
  bookNowPath: string;
}

function getServiceBookingHref(
  serviceId: string,
  user: User | null,
  dashboardPath: string
): string {
  if (!user) {
    return `/register?redirect=${encodeURIComponent(`/customer/services?serviceId=${serviceId}`)}`;
  }
  if (user.mustChangePassword) {
    return '/change-password';
  }
  if (user.role === 'CUSTOMER') {
    return `/customer/services?serviceId=${serviceId}`;
  }
  return dashboardPath;
}

export default function LandingServices({
  studio,
  services,
  loading,
  error,
  user,
  dashboardPath,
  bookNowPath,
}: LandingServicesProps) {
  const [activeService, setActiveService] = useState<ServiceItem | null>(null);
  const [modalClosing, setModalClosing] = useState(false);

  const closeServiceModal = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setActiveService(null);
      return;
    }
    setModalClosing(true);
    window.setTimeout(() => {
      setActiveService(null);
      setModalClosing(false);
    }, 180);
  };

  useEffect(() => {
    if (!activeService) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeServiceModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeService]);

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
                From intimate celebrations and studio portraiture to commercial campaigns, explore
                every active discipline available to commission with {studio.studioName}.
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
            {[1, 2, 3, 4, 5, 6].map((item) => (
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
              const serviceBookingHref = getServiceBookingHref(service.id, user, dashboardPath);
              const hasPrice =
                service.basePrice !== null &&
                service.basePrice !== '' &&
                Number(service.basePrice) > 0;

              return (
                <RevealOnScroll key={service.id} delayMs={index * 55} className="h-full min-w-0">
                  <article className="group flex h-full flex-col justify-between overflow-hidden rounded-[20px] border border-luxury-obsidian/10 bg-luxury-ivory transition-all duration-300 ease-out hover:-translate-y-1 hover:border-luxury-gold/80 hover:shadow-[0_16px_36px_-14px_rgba(21,21,21,0.14)] motion-reduce:transform-none">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="relative aspect-[4/5] overflow-hidden rounded-t-[19px] bg-luxury-obsidian/5 sm:aspect-[4/3]">
                        <img
                          src={visual.src}
                          alt={`${service.name} — ${visual.alt}`}
                          loading="lazy"
                          decoding="async"
                          className={`h-full w-full object-cover ${visual.objectPosition} transition-transform duration-700 ease-out group-hover:scale-[1.06] motion-reduce:transform-none`}
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-luxury-obsidian/35 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                      </div>

                      <div className="flex flex-1 flex-col p-5 sm:p-7">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-full border border-luxury-gold/35 bg-luxury-cream px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-luxury-bronze">
                            {hasPrice
                              ? `From ${formatLandingMoney(service.basePrice!, studio.currencyCode)}`
                              : 'Request a quotation'}
                          </span>

                          {service.durationMinutes && (
                            <span className="rounded-full border border-luxury-obsidian/10 bg-white/80 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-luxury-warmgray">
                              {service.durationMinutes} min base
                            </span>
                          )}
                        </div>

                        <h3 className="mt-2.5 min-w-0 break-words font-serif text-xl font-medium text-luxury-obsidian sm:text-2xl">
                          {service.name}
                        </h3>

                        <p className="mt-3 flex-1 break-words text-sm leading-relaxed text-luxury-warmgray">
                          {service.description ||
                            'Tailored editorial coverage, composed lighting direction, and curated private gallery delivery.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-luxury-obsidian/10 px-5 py-4 sm:px-7">
                      <button
                        type="button"
                        onClick={() => setActiveService(service)}
                        className="group/btn inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-2 text-xs font-semibold uppercase tracking-[0.16em] text-luxury-obsidian transition-colors duration-300 hover:text-luxury-bronze focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold"
                      >
                        Explore Service
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/btn:translate-x-1" />
                      </button>

                      <Link
                        to={serviceBookingHref}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-luxury-obsidian bg-luxury-obsidian px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-luxury-gold hover:bg-luxury-gold hover:text-luxury-obsidian hover:shadow-[0_8px_18px_-6px_rgba(200,164,106,0.4)] active:translate-y-0 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold motion-reduce:transform-none"
                      >
                        Book Now
                      </Link>
                    </div>
                  </article>
                </RevealOnScroll>
              );
            })}
          </div>
        )}
      </div>

      {/* Accessible Service Detail Preview Modal */}
      {activeService && (() => {
        const svcIndex = services.findIndex((s) => s.id === activeService.id);
        const visual = getServiceEditorialVisual(activeService.name, Math.max(svcIndex, 0));
        const hasPrice =
          activeService.basePrice !== null &&
          activeService.basePrice !== '' &&
          Number(activeService.basePrice) > 0;
        const bookingHref = getServiceBookingHref(activeService.id, user, dashboardPath);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeService.name}
            className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm transition-opacity duration-200 sm:p-6 ${
              modalClosing ? 'opacity-0' : 'animate-filter-enter opacity-100'
            }`}
            onClick={closeServiceModal}
          >
            <div
              className={`relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[20px] border border-luxury-gold/40 bg-luxury-ivory text-luxury-obsidian shadow-2xl transition-transform duration-200 ${
                modalClosing ? 'scale-[0.97]' : 'scale-100'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={closeServiceModal}
                aria-label="Close service details"
                className="absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-white/25 bg-luxury-obsidian/80 text-white transition-all duration-300 hover:border-luxury-gold hover:bg-luxury-gold hover:text-luxury-obsidian active:scale-[0.95] focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold sm:right-4 sm:top-4"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="overflow-y-auto">
                <div className="relative aspect-[16/9] max-h-[38dvh] w-full overflow-hidden rounded-t-[19px] bg-luxury-obsidian">
                  <img
                    src={visual.src}
                    alt={`${activeService.name} — ${visual.alt}`}
                    className={`h-full w-full object-cover ${visual.objectPosition}`}
                  />
                </div>

                <div className="p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full border border-luxury-gold/35 bg-luxury-cream px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-luxury-bronze">
                      {hasPrice
                        ? `Starting from ${formatLandingMoney(activeService.basePrice!, studio.currencyCode)}`
                        : 'Request a quotation'}
                    </span>
                    {activeService.durationMinutes && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-luxury-obsidian/10 bg-white/80 px-3 py-1 text-xs text-luxury-warmgray">
                        <Clock className="h-3.5 w-3.5 text-luxury-bronze" />
                        {activeService.durationMinutes} min base session
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 font-serif text-2xl font-medium text-luxury-obsidian sm:text-3xl">
                    {activeService.name}
                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-luxury-warmgray sm:text-base">
                    {activeService.description ||
                      'Tailored editorial coverage, composed lighting direction, and curated private gallery delivery.'}
                  </p>

                  {activeService.packages.length > 0 ? (
                    <div className="mt-6 border-t border-luxury-obsidian/10 pt-5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-luxury-charcoal">
                        Available Packages in Booking Portal
                      </p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {activeService.packages.map((pkg) => (
                          <div
                            key={pkg.id}
                            className="rounded-[12px] border border-luxury-obsidian/10 bg-luxury-cream/70 p-4 transition-colors hover:border-luxury-gold/60"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-serif text-base font-medium text-luxury-obsidian">
                                {pkg.name}
                              </span>
                              <span className="text-xs font-semibold text-luxury-bronze">
                                {formatLandingMoney(pkg.price, studio.currencyCode)}
                              </span>
                            </div>
                            {pkg.includedPhotos !== null && (
                              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-luxury-warmgray">
                                <Images className="h-3.5 w-3.5 text-luxury-bronze" />
                                {pkg.includedPhotos} Edited Deliverables
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-luxury-obsidian/10 bg-luxury-cream/60 p-4 text-xs leading-relaxed text-luxury-warmgray">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-luxury-bronze" />
                      <span>
                        Custom quotation service: submit your preferred date and brief in the client
                        portal to receive an itemized studio quotation and digital contract.
                      </span>
                    </div>
                  )}

                  <div className="mt-7 flex flex-col gap-3 border-t border-luxury-obsidian/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-luxury-warmgray">
                      Confirmed commissions include {studio.includedRevisionRounds} gallery revision{' '}
                      {studio.includedRevisionRounds === 1 ? 'round' : 'rounds'}.
                    </span>

                    <Link
                      to={bookingHref}
                      onClick={() => setActiveService(null)}
                      className="luxury-btn-dark min-h-[46px]"
                    >
                      Book Now
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
