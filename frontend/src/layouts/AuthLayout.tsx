import React from 'react';
import BrandLogo from '../components/common/BrandLogo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export default function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-studio-canvas">
      {/* Left luxury studio visual panel */}
      <div className="relative hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between overflow-hidden bg-studio-navy p-10 text-white">
        <img
          src="/images/auth-studio.jpg"
          alt="Deva Photography Studio"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-studio-navy via-studio-navy/70 to-studio-navy/50" />

        <div className="relative z-10">
          <BrandLogo variant="dark" />
        </div>

        <div className="relative z-10 space-y-4">
          <span className="inline-flex items-center rounded-full border border-brand-400/40 bg-brand-500/15 px-3 py-1 text-xs font-semibold text-brand-300">
            Studio Management Portal
          </span>
          <h2 className="font-serif text-3xl font-bold leading-snug text-white">
            Timeless photography workflows, crafted for your studio.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Manage bookings, custom quotations, contracts, manual bank-transfer
            verification, photography assignments, and private customer galleries in one
            unified workspace.
          </p>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          © {new Date().getFullYear()} Deva Photography Studio
        </p>
      </div>

      {/* Right form panel */}
      <div className="flex lg:col-span-7 xl:col-span-7 flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo variant="light" />
          </div>

          <div className="studio-card p-7 sm:p-9">
            <div className="mb-6">
              <h1 className="font-serif text-2xl font-bold text-studio-navy">{title}</h1>
              <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
