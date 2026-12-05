import React from 'react';
import { ArrowRight, Camera, Gem, Heart, Image as ImageIcon, User, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import BrandLogo from '../components/common/BrandLogo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  activeTab?: 'login' | 'register' | null;
  cardWidth?: 'md' | 'lg';
  redirectSuffix?: string;
  children: React.ReactNode;
}

const STUDIO_HIGHLIGHTS = [
  { label: 'Professional Photography', icon: Camera },
  { label: 'Creative Excellence', icon: Gem },
  { label: 'Timeless Memories', icon: Heart },
];

export default function AuthLayout({
  title,
  subtitle,
  activeTab = null,
  cardWidth = 'md',
  redirectSuffix = '',
  children,
}: AuthLayoutProps) {
  const loginHref = `/login${redirectSuffix}`;
  const registerHref = `/register${redirectSuffix}`;
  const cardWidthClass = cardWidth === 'lg' ? 'max-w-[560px]' : 'max-w-[440px]';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#1a1510] text-white">
      {/* Continuous Full-Bleed Wedding Photography Backdrop Visible Across All Screen Sizes */}
      <div className="pointer-events-none fixed inset-0">
        <img
          src="/images/auth-wedding-backdrop.jpg"
          alt="Bride and groom standing together in warm candlelit wedding arch"
          className="h-full w-full scale-[1.08] object-cover object-[52%_20%] sm:object-[50%_20%] lg:scale-[1.12] lg:object-[47%_20%]"
        />
        {/* Light, luminous gradient scrims preserving natural candlelight and floral tones while keeping text legible */}
        <div className="absolute inset-0 bg-black/25" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/10 to-black/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/30" />
      </div>

      {/* Main Responsive Content Container */}
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1440px] flex-col justify-between px-4 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-8 xl:px-16">
        {/* Top Bar Brand (Desktop & Mobile) */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <BrandLogo to="/" variant="dark" subtitle="Capture Life's Best Moments" />

          <Link
            to="/#portfolio"
            className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-medium text-white backdrop-blur-md transition hover:border-[#E6C384] hover:bg-white/20 lg:hidden"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[#F4DCAA]" />
            <span>Portfolio</span>
          </Link>
        </div>

        {/* Mobile Compact Welcome Header Floating Over Visible Backdrop */}
        <div className="mt-6 mb-4 lg:hidden">
          <p className="font-serif text-xl italic leading-none text-[#F4DCAA] drop-shadow-sm sm:text-2xl">
            Welcome to
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-white drop-shadow-sm sm:text-4xl">
            Deva Photography
          </h2>
        </div>

        {/* Responsive Split: Left Editorial Welcome / Right Translucent Frosted Glass Card */}
        <div className="my-auto grid w-full items-center gap-8 py-2 lg:grid-cols-12 lg:gap-10 lg:py-6">
          {/* Left Studio Welcome & Highlights (Desktop) */}
          <div className="hidden min-w-0 flex-col justify-center lg:col-span-6 lg:flex xl:col-span-6">
            <div className="max-w-lg animate-hero-fade-up">
              <p className="font-serif text-3xl italic leading-tight text-[#F4DCAA] drop-shadow-sm xl:text-[2.5rem]">
                Welcome to
              </p>
              <h2 className="mt-1 font-serif text-4xl font-semibold leading-[1.08] tracking-tight text-white drop-shadow-sm xl:text-[3.4rem]">
                Deva Photography
              </h2>

              <p className="mt-5 max-w-md text-base leading-relaxed text-white/90 drop-shadow-sm xl:text-lg">
                Timeless photography workflows, crafted for your studio.
              </p>

              <div
                className="mt-5 h-px w-20 bg-gradient-to-r from-[#E6C384] to-transparent"
                aria-hidden="true"
              />

              <div className="mt-7">
                <Link
                  to="/#portfolio"
                  className="group inline-flex items-center gap-3 rounded-full border border-[#E6C384]/70 bg-white/10 px-6 py-3 text-sm font-medium text-white backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E6C384] hover:bg-[#E6C384] hover:text-[#11100E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C384] motion-reduce:transform-none"
                >
                  <ImageIcon className="h-4 w-4 text-[#F4DCAA] transition-colors group-hover:text-[#11100E]" />
                  <span>Explore Our Portfolio</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </div>

              {/* Three Studio Pillars */}
              <div className="mt-10 grid max-w-md grid-cols-3 divide-x divide-white/25 border-t border-white/20 pt-6">
                {STUDIO_HIGHLIGHTS.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className={`flex flex-col items-start gap-2 ${
                        idx > 0 ? 'pl-4 xl:pl-5' : ''
                      } ${idx < STUDIO_HIGHLIGHTS.length - 1 ? 'pr-4 xl:pr-5' : ''}`}
                    >
                      <Icon className="h-4 w-4 text-[#F4DCAA] drop-shadow-sm" strokeWidth={1.75} />
                      <span className="text-xs font-medium leading-snug text-white drop-shadow-sm">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Translucent Frosted Glass Authentication Card */}
          <div className="flex w-full justify-center lg:col-span-6 lg:justify-end xl:col-span-6">
            <div className={`auth-glass-card animate-filter-enter w-full ${cardWidthClass} p-5 sm:p-7`}>
              {/* Unified Translucent Login / Register Navigation Tabs */}
              {activeTab && (
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="mb-6 grid grid-cols-2 gap-1.5 rounded-[14px] border border-white/25 bg-white/[0.08] p-1 backdrop-blur-md"
                >
                  <Link
                    to={loginHref}
                    role="tab"
                    aria-selected={activeTab === 'login'}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] px-3 text-sm font-semibold transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C384] ${
                      activeTab === 'login'
                        ? 'bg-gradient-to-r from-[#E6C384] to-[#C8A46A] text-[#11100E] shadow-sm'
                        : 'text-white/90 hover:bg-white/10 hover:text-[#F4DCAA]'
                    }`}
                  >
                    <User className="h-4 w-4 shrink-0" />
                    <span>Login</span>
                  </Link>

                  <Link
                    to={registerHref}
                    role="tab"
                    aria-selected={activeTab === 'register'}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] px-3 text-sm font-semibold transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C384] ${
                      activeTab === 'register'
                        ? 'bg-gradient-to-r from-[#E6C384] to-[#C8A46A] text-[#11100E] shadow-sm'
                        : 'text-white/90 hover:bg-white/10 hover:text-[#F4DCAA]'
                    }`}
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>Register</span>
                  </Link>
                </div>
              )}

              {/* Card Header */}
              <div className="mb-6 border-b border-white/20 pb-5 text-center">
                <h1 className="font-serif text-2xl font-semibold tracking-tight text-white drop-shadow-sm sm:text-[1.85rem]">
                  {title}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-white/80">{subtitle}</p>
              </div>

              {children}
            </div>
          </div>
        </div>

        {/* Mobile Highlights & Shared Footer */}
        <div className="mt-8 space-y-4 lg:mt-4 lg:space-y-0">
          <div className="grid grid-cols-3 gap-3 rounded-[16px] border border-white/20 bg-white/[0.08] px-3 py-3.5 text-center backdrop-blur-md lg:hidden">
            {STUDIO_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex flex-col items-center gap-1.5">
                  <Icon className="h-4 w-4 text-[#F4DCAA]" strokeWidth={1.75} />
                  <span className="text-[11px] font-medium leading-tight text-white/95">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-white/80 drop-shadow-sm">
            <span>© {new Date().getFullYear()} Deva Photography Studio. All rights reserved.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
