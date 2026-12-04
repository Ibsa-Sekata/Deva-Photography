import { useMemo, useState } from 'react';
import { ArrowRight, Camera, Check, Clock, Images } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicStudioSummary, ServiceItem, ServicePackage } from '../../types';
import { formatLandingMoney } from './landingUtils';

interface LandingPackagesProps {
  studio: PublicStudioSummary;
  services: ServiceItem[];
  loading: boolean;
  bookNowPath: string;
}

interface PackageWithService extends ServicePackage {
  serviceName: string;
}

export default function LandingPackages({
  studio,
  services,
  loading,
  bookNowPath,
}: LandingPackagesProps) {
  const [selectedServiceId, setSelectedServiceId] = useState<string>('ALL');

  const servicesWithPackages = useMemo(
    () => services.filter((s) => s.packages.length > 0),
    [services]
  );

  const allPackages: PackageWithService[] = useMemo(() => {
    const items: PackageWithService[] = [];
    for (const service of services) {
      for (const pkg of service.packages) {
        items.push({ ...pkg, serviceName: service.name });
      }
    }
    return items.sort((a, b) => Number(a.price) - Number(b.price));
  }, [services]);

  const visiblePackages = useMemo(() => {
    if (selectedServiceId === 'ALL') return allPackages;
    return allPackages.filter((pkg) => pkg.serviceId === selectedServiceId);
  }, [allPackages, selectedServiceId]);

  const featuredPackageId = useMemo(() => {
    if (visiblePackages.length < 3) return null;
    const midIdx = Math.floor(visiblePackages.length / 2);
    return visiblePackages[midIdx]?.id ?? null;
  }, [visiblePackages]);

  return (
    <section
      id="packages"
      aria-labelledby="packages-heading"
      className="bg-luxury-cream py-20 text-luxury-obsidian lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-luxury-obsidian/10 pb-8">
          <div className="max-w-2xl">
            <p className="landing-eyebrow">Packages &amp; Investment</p>
            <h2
              id="packages-heading"
              className="mt-3 font-serif text-3xl font-medium tracking-tight text-luxury-obsidian sm:text-4xl lg:text-5xl"
            >
              Photography Packages
            </h2>
            <p className="mt-3 text-base leading-relaxed text-luxury-warmgray">
              Transparent session packages published from our live studio directory. Every booking
              is secured with a {studio.depositPercentage}% deposit verified by our studio team.
            </p>
          </div>

          {servicesWithPackages.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter packages by service">
              <button
                type="button"
                onClick={() => setSelectedServiceId('ALL')}
                className={`rounded-sm px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition ${
                  selectedServiceId === 'ALL'
                    ? 'bg-luxury-obsidian text-white'
                    : 'border border-luxury-obsidian/15 bg-luxury-ivory text-luxury-warmgray hover:border-luxury-gold hover:text-luxury-obsidian'
                }`}
              >
                All Packages
              </button>
              {servicesWithPackages.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => setSelectedServiceId(service.id)}
                  className={`rounded-sm px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition ${
                    selectedServiceId === service.id
                      ? 'bg-luxury-obsidian text-white'
                      : 'border border-luxury-obsidian/15 bg-luxury-ivory text-luxury-warmgray hover:border-luxury-gold hover:text-luxury-obsidian'
                  }`}
                >
                  {service.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-96 animate-pulse border border-luxury-obsidian/10 bg-luxury-ivory p-8"
              />
            ))}
          </div>
        ) : visiblePackages.length === 0 ? (
          <div className="mt-12 border border-dashed border-luxury-obsidian/20 bg-luxury-ivory p-12 text-center">
            <Camera className="mx-auto h-9 w-9 text-luxury-bronze" strokeWidth={1.5} />
            <h3 className="mt-4 font-serif text-xl font-medium text-luxury-obsidian">
              Custom Quotations Available
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-luxury-warmgray">
              No active fixed packages are listed right now, or this service uses bespoke quoting.
              Submit a session request to receive an itemized custom quotation.
            </p>
            <div className="mt-6">
              <Link to={bookNowPath} className="luxury-btn-dark">
                Request Custom Quotation
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {visiblePackages.map((pkg) => {
              const isHighlighted = featuredPackageId === pkg.id;
              return (
                <article
                  key={pkg.id}
                  className={`flex flex-col justify-between border p-8 transition duration-300 ${
                    isHighlighted
                      ? 'border-luxury-gold bg-luxury-charcoal text-white'
                      : 'border-luxury-obsidian/15 bg-luxury-ivory text-luxury-obsidian hover:border-luxury-gold'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-[0.22em] ${
                          isHighlighted ? 'text-luxury-gold' : 'text-luxury-bronze'
                        }`}
                      >
                        {pkg.serviceName}
                      </span>
                      {isHighlighted && (
                        <span className="border border-luxury-gold/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-luxury-gold">
                          Signature Choice
                        </span>
                      )}
                    </div>

                    <h3
                      className={`mt-4 font-serif text-2xl font-medium ${
                        isHighlighted ? 'text-white' : 'text-luxury-obsidian'
                      }`}
                    >
                      {pkg.name}
                    </h3>

                    <p
                      className={`mt-5 font-serif text-4xl font-medium ${
                        isHighlighted ? 'text-luxury-gold' : 'text-luxury-obsidian'
                      }`}
                    >
                      {formatLandingMoney(pkg.price, studio.currencyCode)}
                    </p>

                    {pkg.description && (
                      <p
                        className={`mt-4 text-sm leading-relaxed ${
                          isHighlighted ? 'text-white/75' : 'text-luxury-warmgray'
                        }`}
                      >
                        {pkg.description}
                      </p>
                    )}

                    <ul
                      className={`mt-7 space-y-3 border-t pt-6 text-sm ${
                        isHighlighted ? 'border-white/10 text-white/85' : 'border-luxury-obsidian/10 text-luxury-charcoal'
                      }`}
                    >
                      {pkg.includedPhotos !== null && (
                        <li className="flex items-center gap-3">
                          <Images className="h-4 w-4 shrink-0 text-luxury-gold" strokeWidth={1.6} />
                          <span>{pkg.includedPhotos} Edited High-Resolution Photographs</span>
                        </li>
                      )}
                      {pkg.durationMinutes !== null && (
                        <li className="flex items-center gap-3">
                          <Clock className="h-4 w-4 shrink-0 text-luxury-gold" strokeWidth={1.6} />
                          <span>{pkg.durationMinutes} Minutes Session Coverage</span>
                        </li>
                      )}
                      <li className="flex items-center gap-3">
                        <Check className="h-4 w-4 shrink-0 text-luxury-gold" strokeWidth={1.6} />
                        <span>
                          {studio.includedRevisionRounds} Included Revision{' '}
                          {studio.includedRevisionRounds === 1 ? 'Round' : 'Rounds'}
                        </span>
                      </li>
                      <li className="flex items-center gap-3">
                        <Check className="h-4 w-4 shrink-0 text-luxury-gold" strokeWidth={1.6} />
                        <span>Private Online Proofing &amp; Download Gallery</span>
                      </li>
                    </ul>
                  </div>

                  <div className="mt-8 pt-2">
                    <Link
                      to={bookNowPath}
                      className={`w-full ${
                        isHighlighted ? 'luxury-btn-gold' : 'luxury-btn-dark'
                      }`}
                    >
                      Book Now
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
