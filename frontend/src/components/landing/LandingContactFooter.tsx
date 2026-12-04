import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HealthStatus } from '../../services/dashboard.service';
import type { PublicStudioSummary, ServiceItem, User } from '../../types';
import BrandLogo from '../common/BrandLogo';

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
      {/* 11. Contact & Final Booking Call-to-Action */}
      <section
        id="contact"
        aria-labelledby="contact-cta-heading"
        className="relative isolate overflow-hidden bg-luxury-obsidian py-24 text-white lg:py-32"
      >
        <img
          src="/images/portfolio-nature-story.jpg"
          alt="Romantic outdoor golden-hour silhouette representing Deva Photography storytelling"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-luxury-obsidian via-luxury-obsidian/80 to-luxury-obsidian/90" />

        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-3">
            <span className="h-px w-8 bg-luxury-gold" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-luxury-gold">
              Studio Reservations · {studio.studioName}
            </span>
            <span className="h-px w-8 bg-luxury-gold" aria-hidden="true" />
          </div>

          <h2
            id="contact-cta-heading"
            className="mt-6 font-serif text-4xl font-medium leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl"
          >
            Let&apos;s Create Something{' '}
            <span className="italic text-luxury-gold">Beautiful Together.</span>
          </h2>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/75">
            Inquire directly through our client portal to reserve your date, request a custom
            quotation in {studio.currencyCode}, and collaborate with {studio.studioName} from initial
            consultation ({studio.depositPercentage}% deposit upon confirmation) through final
            private gallery delivery.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link to={bookNowPath} className="luxury-btn-gold px-8 py-3.5">
              Book Your Session
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <a href="#services" className="luxury-btn-outline-light px-8 py-3.5">
              Explore Our Services
            </a>
          </div>
        </div>
      </section>

      {/* 12. Premium Architectural Footer */}
      <footer className="border-t border-white/10 bg-luxury-obsidian text-luxury-warmgray">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-12">
            {/* Brand Column */}
            <div className="md:col-span-5">
              <BrandLogo to="/" variant="dark" subtitle={studio.studioName} />
              <p className="mt-5 max-w-sm text-sm leading-relaxed text-luxury-warmgray">
                Luxury wedding, portrait, event, and editorial studio photography craft—combining
                timeless aesthetic direction with structured client planning and private gallery
                preservation.
              </p>
              <p className="mt-4 text-xs text-white/60">
                Billing Currency: {studio.currencyCode} · Standard Deposit:{' '}
                {studio.depositPercentage}% · Revisions Included: {studio.includedRevisionRounds}
              </p>
            </div>

            {/* Quick Navigation */}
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
                  <a href="#portfolio" className="transition hover:text-white">
                    Portfolio
                  </a>
                </li>
                <li>
                  <a href="#about" className="transition hover:text-white">
                    About
                  </a>
                </li>
                <li>
                  <a href="#testimonials" className="transition hover:text-white">
                    Testimonials
                  </a>
                </li>
                <li>
                  <a href="#faq" className="transition hover:text-white">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            {/* Live Services Links */}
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
                <li>
                  <a href="#packages" className="transition hover:text-white">
                    Packages &amp; Pricing
                  </a>
                </li>
              </ul>
            </div>

            {/* Client & Studio Portal */}
            <div className="md:col-span-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                Studio Portal
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to={bookNowPath} className="transition hover:text-white">
                    Book a Session
                  </Link>
                </li>
                {user ? (
                  <li>
                    <Link to={dashboardPath} className="transition hover:text-white">
                      {user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace
                    </Link>
                  </li>
                ) : (
                  <>
                    <li>
                      <Link to="/login" className="transition hover:text-white">
                        Client &amp; Staff Login
                      </Link>
                    </li>
                    <li>
                      <Link to="/register" className="transition hover:text-white">
                        Client Registration
                      </Link>
                    </li>
                  </>
                )}
                <li>
                  <a href="#process" className="transition hover:text-white">
                    Booking Process
                  </a>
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
