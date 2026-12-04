import { useEffect, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { User } from '../../types';
import BrandLogo from '../common/BrandLogo';

interface LandingNavbarProps {
  studioName: string;
  user: User | null;
  dashboardPath: string;
  bookNowPath: string;
}

const NAV_LINKS = [
  { href: '#hero', label: 'Home' },
  { href: '#services', label: 'Services' },
  { href: '#portfolio', label: 'Portfolio' },
  { href: '#packages', label: 'Packages' },
  { href: '#about', label: 'About' },
  { href: '#testimonials', label: 'Testimonials' },
  { href: '#faq', label: 'FAQ' },
  { href: '#contact', label: 'Contact' },
];

export default function LandingNavbar({
  studioName,
  user,
  dashboardPath,
  bookNowPath,
}: LandingNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
        scrolled || mobileOpen
          ? 'border-b border-luxury-gold/20 bg-luxury-obsidian/95 py-2.5 backdrop-blur-md'
          : 'border-b border-white/10 bg-gradient-to-b from-luxury-obsidian/80 to-transparent py-4'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <BrandLogo to="/" variant="dark" subtitle={studioName} />

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 xl:gap-7 lg:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/80 transition hover:text-luxury-gold focus:outline-none focus-visible:text-luxury-gold focus-visible:underline focus-visible:underline-offset-4"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <>
              <Link
                to={dashboardPath}
                className="text-xs font-medium uppercase tracking-[0.16em] text-white/85 transition hover:text-luxury-gold focus:outline-none focus-visible:underline"
              >
                {user.role.toLowerCase()} Workspace
              </Link>
              <Link to={bookNowPath} className="luxury-btn-gold px-5 py-2.5">
                {user.role === 'CUSTOMER' ? 'Book Now' : 'Portal'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-white/85 transition hover:text-luxury-gold focus:outline-none focus-visible:underline"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-sm border border-white/25 px-3.5 py-2 text-xs font-medium uppercase tracking-[0.16em] text-white transition hover:border-luxury-gold hover:text-luxury-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold"
              >
                Register
              </Link>
              <Link to={bookNowPath} className="luxury-btn-gold px-5 py-2.5">
                Book Now
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="landing-mobile-drawer"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-white/20 bg-luxury-obsidian/70 text-white transition hover:border-luxury-gold hover:text-luxury-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="landing-mobile-drawer"
          className="border-t border-white/10 bg-luxury-obsidian px-5 pb-6 pt-4 lg:hidden"
        >
          <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-1.5">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-sm px-3 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-white/85 transition hover:bg-white/5 hover:text-luxury-gold"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-5 flex flex-col gap-2.5 border-t border-white/10 pt-5">
            {user ? (
              <>
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="luxury-btn-outline-light w-full"
                >
                  Open {user.role.toLowerCase()} Workspace
                </Link>
                {user.role === 'CUSTOMER' && (
                  <Link
                    to="/customer/services"
                    onClick={() => setMobileOpen(false)}
                    className="luxury-btn-gold w-full"
                  >
                    Book Now
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="luxury-btn-outline-light"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="luxury-btn-outline-light"
                  >
                    Register
                  </Link>
                </div>
                <Link
                  to={bookNowPath}
                  onClick={() => setMobileOpen(false)}
                  className="luxury-btn-gold w-full"
                >
                  Book Your Session
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
