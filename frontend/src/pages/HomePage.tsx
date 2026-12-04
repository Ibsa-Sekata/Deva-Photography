import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck,
  Camera,
  CheckCircle2,
  CreditCard,
  Images,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import {
  fetchHealthStatus,
  fetchPublicServices,
  type HealthStatus,
} from '../services/dashboard.service';
import type { ServiceItem } from '../types';

export default function HomePage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);

  useEffect(() => {
    fetchHealthStatus()
      .then((res) => setHealth(res))
      .catch(() => setHealthError(true));

    fetchPublicServices()
      .then((list) => setServices(list))
      .catch(() => setServices([]))
      .finally(() => setLoadingServices(false));
  }, []);

  const dashboardPath = user
    ? user.mustChangePassword
      ? '/change-password'
      : getRoleDashboardPath(user.role)
    : '/login';

  return (
    <div className="min-h-screen bg-studio-canvas text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-studio-navy/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo variant="dark" />

          <div className="flex items-center gap-3">
            {user ? (
              <Link to={dashboardPath} className="studio-btn-gold">
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition"
                >
                  Sign In
                </Link>
                <Link to="/register" className="studio-btn-gold">
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-studio-navy text-white">
        <img
          src="/images/hero-studio.jpg"
          alt="Deva Photography Studio session"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-studio-navy via-studio-navy/85 to-studio-navy/35" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-400/40 bg-brand-500/15 px-3.5 py-1 text-xs font-semibold text-brand-300">
              <Sparkles className="h-3.5 w-3.5" />
              Deva Photography Studio Management System
            </div>

            <h1 className="mt-5 font-serif text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Capture Life&apos;s Best Moments with Precision &amp; Grace
            </h1>

            <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
              Book studio sessions, review custom quotations and service contracts,
              submit bank transfer receipts for verification, and access your curated
              private photo galleries.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {user ? (
                <Link to={dashboardPath} className="studio-btn-gold px-6 py-3">
                  Open {user.role.toLowerCase()} workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link to="/register" className="studio-btn-gold px-6 py-3">
                    Book a Session
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    Staff &amp; Customer Login
                  </Link>
                </>
              )}
            </div>

            {/* Live API & PostgreSQL connection indicator */}
            <div className="mt-8 inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs text-slate-300">
              {health ? (
                <>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      health.database === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    API: {health.status.toUpperCase()} · Database: {health.database}
                  </span>
                </>
              ) : healthError ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  <span>Backend API unreachable</span>
                </>
              ) : (
                <span>Checking studio API status…</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Studio Workflow Highlights */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="studio-card p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 border border-brand-200">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-serif text-lg font-bold text-studio-navy">
              Guided Booking &amp; Quotations
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Choose a standard package or request a custom shoot. Receive transparent
              itemized quotations and digital service contracts before confirmation.
            </p>
          </div>

          <div className="studio-card p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <CreditCard className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-serif text-lg font-bold text-studio-navy">
              Verified Bank Transfers
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Transfer directly to our official studio bank account and upload your
              receipt. Every submission is manually verified by our studio Admin.
            </p>
          </div>

          <div className="studio-card p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-50 text-purple-600 border border-purple-200">
              <Images className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-serif text-lg font-bold text-studio-navy">
              Private Galleries &amp; Revisions
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Review watermarked/protected previews, mark favorites, request revisions,
              and download your final published high-resolution photographs securely.
            </p>
          </div>
        </div>
      </section>

      {/* Live Services Catalogue from Backend */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Live Studio Catalogue
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-studio-navy">
              Photography Services &amp; Packages
            </h2>
          </div>
          <Link to={user ? dashboardPath : '/register'} className="studio-btn-outline">
            {user ? 'Open Workspace' : 'Register to Book'}
          </Link>
        </div>

        {loadingServices ? (
          <div className="studio-card p-10 text-center text-sm text-slate-500">
            Loading active studio services…
          </div>
        ) : services.length === 0 ? (
          <div className="studio-card p-10 text-center">
            <Camera className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-studio-navy">
              No active services published yet
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Once an Administrator creates active photography services and packages, they
              will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <div key={service.id} className="studio-card flex flex-col p-6">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-serif text-lg font-bold text-studio-navy">
                    {service.name}
                  </h3>
                  {service.basePrice && (
                    <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 border border-brand-200">
                      From ETB {service.basePrice}
                    </span>
                  )}
                </div>
                {service.description && (
                  <p className="mt-2 text-sm text-slate-600">{service.description}</p>
                )}

                {service.packages.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Packages
                    </p>
                    {service.packages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm"
                      >
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <CheckCircle2 className="h-4 w-4 text-brand-500" />
                          {pkg.name}
                        </span>
                        <span className="font-semibold text-studio-navy">
                          ETB {pkg.price}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} Deva Photography Studio Management System</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-brand-500" />
            Role-based access &amp; manual bank-transfer verification
          </span>
        </div>
      </footer>
    </div>
  );
}
