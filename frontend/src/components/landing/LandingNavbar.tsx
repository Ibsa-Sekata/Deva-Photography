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
  { href: '#about', label: 'About' },
  { href: '#services', label: 'Services' },
  { href: '#portfolio', label: 'Portfolio' },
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
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${scrolled || mobileOpen
          ? 'border-b border-luxury-gold/20 bg-luxury-obsidian/95 py-2.5 backdrop-blur-md'
          : 'border-b border-white/10 bg-gradient-to-b from-luxury-obsidian/80 to-transparent py-3.5 sm:py-4'
        }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <BrandLogo to="/" variant="dark" subtitle={studioName} />

        {/* Horizontal navigation on desktop (1024px+); mobile + tablet use drawer */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-6 xl:gap-8 lg:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.2em] text-white/85 transition duration-200 hover:text-luxury-gold focus:outline-none focus-visible:text-luxury-gold focus-visible:underline focus-visible:underline-offset-4"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <>
              <Link to={bookNowPath} className="luxury-btn-gold whitespace-nowrap px-5 py-2.5">
                {user.role === 'CUSTOMER' ? 'Book Now' : 'Book / Portal'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to={dashboardPath}
                className="whitespace-nowrap rounded-[10px] border border-white/25 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-white/90 transition-all duration-300 hover:-translate-y-0.5 hover:border-luxury-gold hover:text-luxury-gold active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold motion-reduce:transform-none"
              >
                {user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace
              </Link>
            </>
          ) : (
            <>
              <Link to={bookNowPath} className="luxury-btn-gold whitespace-nowrap px-5 py-2.5">
                Book Now
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/login"
                className="whitespace-nowrap rounded-[10px] border border-white/25 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-white/90 transition-all duration-300 hover:-translate-y-0.5 hover:border-luxury-gold hover:text-luxury-gold active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold motion-reduce:transform-none"
              >
                Login
              </Link>
            </>
          )}
        </div>

        {/* Mobile & Tablet Hamburger Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="landing-mobile-drawer"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-white/20 bg-luxury-obsidian/70 text-white transition-all duration-300 hover:border-luxury-gold hover:text-luxury-gold active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Responsive Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div
          id="landing-mobile-drawer"
          className="max-h-[calc(100dvh-4.25rem)] overflow-y-auto border-t border-white/10 bg-luxury-obsidian px-4 pb-6 pt-3 sm:px-6 lg:hidden"
        >
          <nav aria-label="Mobile and tablet navigation" className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-[10px] px-3 text-xs font-medium uppercase tracking-[0.2em] text-white/85 transition hover:bg-white/5 hover:text-luxury-gold"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-white/10 pt-4 sm:flex-row">
            {user ? (
              <>
                <Link
                  to={bookNowPath}
                  onClick={() => setMobileOpen(false)}
                  className="luxury-btn-gold min-h-[46px] w-full sm:flex-1"
                >
                  {user.role === 'CUSTOMER' ? 'Book Now' : 'Open Portal'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="luxury-btn-outline-light min-h-[46px] w-full sm:flex-1"
                >
                  {user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace
                </Link>
              </>
            ) : (
              <>
                <Link
                  to={bookNowPath}
                  onClick={() => setMobileOpen(false)}
                  className="luxury-btn-gold min-h-[46px] w-full sm:flex-1"
                >
                  Book Now
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="luxury-btn-outline-light min-h-[46px] w-full sm:flex-1"
                >
                  Login
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
