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
      {/* 6. Compact Booking Callout directly under Portfolio */}
      <section
        id="booking-cta"
        aria-labelledby="booking-cta-heading"
        className="border-t border-luxury-obsidian/10 bg-luxury-ivory py-10 text-luxury-obsidian sm:py-12"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
              <div className="max-w-2xl">
                <p className="landing-eyebrow">Reserve Your Date</p>
                <h2
                  id="booking-cta-heading"
                  className="mt-1.5 font-serif text-xl font-medium tracking-tight text-luxury-obsidian sm:text-2xl"
                >
                  Let&apos;s Create Something{' '}
                  <span className="italic text-luxury-bronze">Beautiful Together.</span>
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-luxury-warmgray">
                  Begin your photography request online, explore bespoke options or custom
                  quotations in {studio.currencyCode}, and stay updated from studio scheduling
                  through final delivery on Telegram.
                </p>
              </div>

              <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                <Link
                  to={bookNowPath}
                  className="luxury-btn-dark min-h-[44px] px-5 py-2.5 text-[11px]"
                >
                  Book Your Session
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                <a
                  href="#services"
                  className="luxury-btn-outline-dark min-h-[44px] px-5 py-2.5 text-[11px]"
                >
                  Explore Services
                </a>
              </div>
            </div>
          </RevealOnScroll>
        </div>
      </section>

      {/* 7. Contact Section */}
      <section
        id="contact"
        aria-labelledby="contact-heading"
        className="luxury-section-pad scroll-mt-20 bg-luxury-cream text-luxury-obsidian"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll>
            <div className="grid gap-10 border-t border-luxury-obsidian/10 pt-10 lg:grid-cols-12 lg:gap-14 lg:pt-12">
              <div className="min-w-0 lg:col-span-5">
                <p className="landing-eyebrow">Studio Concierge</p>
                <h2
                  id="contact-heading"
                  className="luxury-section-title mt-3 break-words font-serif font-medium tracking-tight text-luxury-obsidian"
                >
                  Connect With {studio.studioName}
                </h2>
                <p className="luxury-lead mt-4 text-luxury-warmgray">
                  All session inquiries, quotations, booking statements, bank transfer receipt
                  submissions, and final Telegram photo delivery tracking are coordinated through
                  our studio portal.
                </p>
                {(studio.studioPhone || studio.studioEmail || studio.studioAddress) && (
                  <div className="mt-4 space-y-1 text-xs text-luxury-charcoal">
                    {studio.studioPhone && <p>Phone: {studio.studioPhone}</p>}
                    {studio.studioEmail && <p>Email: {studio.studioEmail}</p>}
                    {studio.studioAddress && <p>Studio: {studio.studioAddress}</p>}
                  </div>
                )}

                <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
                  <Link to={bookNowPath} className="luxury-btn-dark min-h-[46px]">
                    Book Now
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {user ? (
                    <Link to={dashboardPath} className="luxury-btn-outline-dark min-h-[46px]">
                      {user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace
                    </Link>
                  ) : (
                    <Link to="/login" className="luxury-btn-outline-dark min-h-[46px]">
                      Login
                    </Link>
                  )}
                </div>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7 lg:grid-cols-3">
                <RevealOnScroll delayMs={40} className="h-full min-w-0">
                  <div className="h-full min-w-0 rounded-[20px] border border-luxury-obsidian/10 bg-luxury-ivory p-5 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-luxury-gold/75 hover:shadow-[0_14px_30px_-14px_rgba(21,21,21,0.12)] motion-reduce:transform-none sm:p-6">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-luxury-gold/30 bg-luxury-cream text-luxury-bronze">
                      <CalendarCheck className="h-4 w-4" strokeWidth={1.6} />
                    </div>
                    <h3 className="mt-4 font-serif text-lg font-medium text-luxury-obsidian">
                      Session Inquiries
                    </h3>
                    <p className="mt-2 break-words text-xs leading-relaxed text-luxury-warmgray">
                      Request photography services, packages, or bespoke coverage dates through your
                      client account.
                    </p>
                  </div>
                </RevealOnScroll>

                <RevealOnScroll delayMs={100} className="h-full min-w-0">
                  <div className="h-full min-w-0 rounded-[20px] border border-luxury-obsidian/10 bg-luxury-ivory p-5 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-luxury-gold/75 hover:shadow-[0_14px_30px_-14px_rgba(21,21,21,0.12)] motion-reduce:transform-none sm:p-6">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-luxury-gold/30 bg-luxury-cream text-luxury-bronze">
                      <CreditCard className="h-4 w-4" strokeWidth={1.6} />
                    </div>
                    <h3 className="mt-4 font-serif text-lg font-medium text-luxury-obsidian">
                      Bank Verification
                    </h3>
                    <p className="mt-2 break-words text-xs leading-relaxed text-luxury-warmgray">
                      Invoiced in {studio.currencyCode} with a {studio.depositPercentage}% deposit via
                      official studio bank transfer verified by Admin.
                    </p>
                  </div>
                </RevealOnScroll>

                <RevealOnScroll delayMs={160} className="h-full min-w-0 sm:col-span-2 lg:col-span-1">
                  <div className="h-full min-w-0 rounded-[20px] border border-luxury-obsidian/10 bg-luxury-ivory p-5 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-luxury-gold/75 hover:shadow-[0_14px_30px_-14px_rgba(21,21,21,0.12)] motion-reduce:transform-none sm:p-6">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-luxury-gold/30 bg-luxury-cream text-luxury-bronze">
                      <Lock className="h-4 w-4" strokeWidth={1.6} />
                    </div>
                    <h3 className="mt-4 font-serif text-lg font-medium text-luxury-obsidian">
                      Private Delivery
                    </h3>
                    <p className="mt-2 break-words text-xs leading-relaxed text-luxury-warmgray">
                      Protected proof galleries including {studio.includedRevisionRounds} curated
                      revision {studio.includedRevisionRounds === 1 ? 'round' : 'rounds'} upon
                      delivery.
                    </p>
                  </div>
                </RevealOnScroll>
              </div>
            </div>
          </RevealOnScroll>
        </div>
      </section>

      {/* 8. Architectural Footer */}
      <footer className="border-t border-white/10 bg-luxury-obsidian text-luxury-warmgray">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12 lg:gap-10">
            {/* Brand Summary */}
            <div className="min-w-0 sm:col-span-2 lg:col-span-5">
              <BrandLogo to="/" variant="dark" subtitle={studio.studioName} />
              <p className="mt-5 max-w-sm text-sm leading-relaxed text-luxury-warmgray">
                Bespoke wedding, couple, portrait, family, graduation, event, and studio
                photography preserved with timeless artistic care.
              </p>
            </div>

            {/* Navigation Links */}
            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                Navigation
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a href="#hero" className="inline-block py-0.5 transition hover:text-white">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#about" className="inline-block py-0.5 transition hover:text-white">
                    About
                  </a>
                </li>
                <li>
                  <a href="#services" className="inline-block py-0.5 transition hover:text-white">
                    Services
                  </a>
                </li>
                <li>
                  <a href="#portfolio" className="inline-block py-0.5 transition hover:text-white">
                    Portfolio
                  </a>
                </li>
                <li>
                  <a href="#contact" className="inline-block py-0.5 transition hover:text-white">
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            {/* Live Studio Services */}
            <div className="lg:col-span-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {services.length > 0 ? (
                  <>
                    {services.slice(0, 5).map((service) => (
                      <li key={service.id} className="min-w-0">
                        <a
                          href="#services"
                          className="inline-block break-words py-0.5 transition hover:text-white"
                        >
                          {service.name}
                        </a>
                      </li>
                    ))}
                    {services.length > 5 && (
                      <li>
                        <a
                          href="#services"
                          className="inline-block py-0.5 text-xs font-semibold uppercase tracking-[0.14em] text-luxury-gold transition hover:text-white"
                        >
                          View all {services.length} services →
                        </a>
                      </li>
                    )}
                  </>
                ) : (
                  <li>
                    <a href="#services" className="inline-block py-0.5 transition hover:text-white">
                      Photography Disciplines
                    </a>
                  </li>
                )}
              </ul>
            </div>

            {/* Studio Access */}
            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                Studio Access
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to={bookNowPath} className="inline-block py-0.5 transition hover:text-white">
                    Book Now
                  </Link>
                </li>
                <li>
                  <Link
                    to={user ? dashboardPath : '/login'}
                    className="inline-block py-0.5 transition hover:text-white"
                  >
                    {user
                      ? `${user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace`
                      : 'Login'}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs sm:flex-row sm:flex-wrap sm:items-center">
            <span className="break-words text-white/55">
              © {new Date().getFullYear()} {studio.studioName}. All rights reserved.
            </span>

            <div className="inline-flex items-center gap-2 text-white/60">
              {health ? (
                <>
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      health.database === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    Studio System: {health.status.toUpperCase()} · Database: {health.database}
                  </span>
                </>
              ) : healthError ? (
                <>
                  <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400" />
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
