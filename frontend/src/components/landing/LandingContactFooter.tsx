import { ArrowRight, CalendarCheck, CreditCard, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HealthStatus } from '../../services/dashboard.service';
import type { PublicStudioSummary, ServiceItem, User } from '../../types';
import BrandLogo from '../common/BrandLogo';
import RevealOnScroll from './RevealOnScroll';

interface LandingContactFooterProps {
  studio: PublicStudioSummary;
  services: ServiceItem[];
  user: User | null;
  dashboardPath: string;
  bookNowPath: string;
  health: HealthStatus | null;
  healthError: boolean;
}

export default function LandingContactFooter({
  studio,
  services,
  user,
  dashboardPath,
  bookNowPath,
  health,
  healthError,
}: LandingContactFooterProps) {
  return (
    <>
      {/* 6. Final Booking Call-to-Action with Subtle Desktop Parallax */}
      <section
        id="booking-cta"
        aria-labelledby="booking-cta-heading"
        className="relative isolate overflow-hidden bg-luxury-charcoal py-28 text-white lg:py-36"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center opacity-50 motion-safe:md:bg-fixed"
          style={{ backgroundImage: "url('/images/cta-cinematic.jpg')" }}
        />
        <img
          src="/images/cta-cinematic.jpg"
          alt="Moody studio lighting illuminating a classic camera silhouette"
          loading="lazy"
          className="sr-only"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-luxury-obsidian/92 via-luxury-obsidian/75 to-luxury-obsidian/55" />

        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <RevealOnScroll>
            <div className="inline-flex items-center gap-3">
              <span className="h-px w-8 bg-luxury-gold" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-luxury-gold">
                Reserve Your Date
              </span>
              <span className="h-px w-8 bg-luxury-gold" aria-hidden="true" />
            </div>

            <h2
              id="booking-cta-heading"
              className="mt-6 font-serif text-4xl font-medium leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl"
            >
              Let&apos;s Create Something{' '}
              <span className="italic text-luxury-gold">Beautiful Together.</span>
            </h2>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/80 sm:text-lg">
              Begin your photography request online, explore bespoke options or custom quotations in{' '}
              {studio.currencyCode}, and collaborate seamlessly from session planning to final
              private gallery delivery.
            </p>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Link to={bookNowPath} className="luxury-btn-gold px-8 py-3.5">
                Book Your Session
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>

              <a href="#services" className="luxury-btn-outline-light px-8 py-3.5">
                Explore Services
              </a>
            </div>
          </RevealOnScroll>
        </div>
      </section>

      {/* 7. Contact Section (Clean Cream Editorial Concierge) */}
      <section
        id="contact"
        aria-labelledby="contact-heading"
        className="scroll-mt-20 bg-luxury-cream py-20 text-luxury-obsidian lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll>
            <div className="grid gap-10 border-t border-luxury-obsidian/10 pt-12 lg:grid-cols-12 lg:gap-14">
              <div className="lg:col-span-5">
                <p className="landing-eyebrow">Studio Concierge</p>
                <h2
                  id="contact-heading"
                  className="mt-3 font-serif text-3xl font-medium tracking-tight text-luxury-obsidian sm:text-4xl"
                >
                  Connect With {studio.studioName}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-luxury-warmgray">
                  All session inquiries, quotations, contracts, bank transfer receipt uploads, and
                  private gallery deliveries are coordinated through our authenticated studio portal.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <Link to={bookNowPath} className="luxury-btn-dark">
                    Book Now
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {user ? (
                    <Link to={dashboardPath} className="luxury-btn-outline-dark">
                      {user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace
                    </Link>
                  ) : (
                    <Link to="/login" className="luxury-btn-outline-dark">
                      Login
                    </Link>
                  )}
                </div>
              </div>

              <div className="grid gap-6 sm:grid-cols-3 lg:col-span-7">
                <div className="border border-luxury-obsidian/10 bg-luxury-ivory p-6">
                  <CalendarCheck className="h-5 w-5 text-luxury-bronze" strokeWidth={1.6} />
                  <h3 className="mt-4 font-serif text-lg font-medium text-luxury-obsidian">
                    Session Inquiries
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-luxury-warmgray">
                    Request photography services, packages, or bespoke coverage dates through your
                    client account.
                  </p>
                </div>

                <div className="border border-luxury-obsidian/10 bg-luxury-ivory p-6">
                  <CreditCard className="h-5 w-5 text-luxury-bronze" strokeWidth={1.6} />
                  <h3 className="mt-4 font-serif text-lg font-medium text-luxury-obsidian">
                    Bank Verification
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-luxury-warmgray">
                    Invoiced in {studio.currencyCode} with a {studio.depositPercentage}% deposit via
                    official studio bank transfer verified by Admin.
                  </p>
                </div>

                <div className="border border-luxury-obsidian/10 bg-luxury-ivory p-6">
                  <Lock className="h-5 w-5 text-luxury-bronze" strokeWidth={1.6} />
                  <h3 className="mt-4 font-serif text-lg font-medium text-luxury-obsidian">
                    Private Delivery
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-luxury-warmgray">
                    Protected proof galleries including {studio.includedRevisionRounds} curated
                    revision {studio.includedRevisionRounds === 1 ? 'round' : 'rounds'} upon
                    delivery.
                  </p>
                </div>
              </div>
            </div>
          </RevealOnScroll>
        </div>
      </section>

      {/* 8. Premium Architectural Footer */}
      <footer className="border-t border-white/10 bg-luxury-obsidian text-luxury-warmgray">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-12">
            {/* Brand Summary */}
            <div className="md:col-span-5">
              <BrandLogo to="/" variant="dark" subtitle={studio.studioName} />
              <p className="mt-5 max-w-sm text-sm leading-relaxed text-luxury-warmgray">
                Bespoke wedding, couple, portrait, family, graduation, event, and studio
                photography preserved with timeless artistic care.
              </p>
            </div>

            {/* Navigation Links (Exact Order) */}
            <div className="md:col-span-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                Navigation
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a href="#hero" className="transition hover:text-white">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#about" className="transition hover:text-white">
                    About
                  </a>
                </li>
                <li>
                  <a href="#services" className="transition hover:text-white">
                    Services
                  </a>
                </li>
                <li>
                  <a href="#portfolio" className="transition hover:text-white">
                    Portfolio
                  </a>
                </li>
                <li>
                  <a href="#contact" className="transition hover:text-white">
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            {/* Live Studio Services */}
            <div className="md:col-span-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {services.length > 0 ? (
                  services.slice(0, 5).map((service) => (
                    <li key={service.id}>
                      <a href="#services" className="transition hover:text-white">
                        {service.name}
                      </a>
                    </li>
                  ))
                ) : (
                  <li>
                    <a href="#services" className="transition hover:text-white">
                      Photography Disciplines
                    </a>
                  </li>
                )}
              </ul>
            </div>

            {/* Studio Access */}
            <div className="md:col-span-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                Studio Access
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to={bookNowPath} className="transition hover:text-white">
                    Book Now
                  </Link>
                </li>
                <li>
                  <Link
                    to={user ? dashboardPath : '/login'}
                    className="transition hover:text-white"
                  >
                    {user
                      ? `${user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace`
                      : 'Login'}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs">
            <span className="text-white/55">
              © {new Date().getFullYear()} {studio.studioName}. All rights reserved.
            </span>

            <div className="inline-flex items-center gap-2 text-white/60">
              {health ? (
                <>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      health.database === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    Studio System: {health.status.toUpperCase()} · Database: {health.database}
                  </span>
                </>
              ) : healthError ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  <span>Studio API unreachable</span>
                </>
              ) : (
                <span>Connecting to studio API…</span>
              )}
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
