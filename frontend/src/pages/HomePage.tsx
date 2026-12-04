import { useEffect, useState } from 'react';
import LandingAbout from '../components/landing/LandingAbout';
import LandingContactFooter from '../components/landing/LandingContactFooter';
import LandingFaq from '../components/landing/LandingFaq';
import LandingHero from '../components/landing/LandingHero';
import LandingHighlights from '../components/landing/LandingHighlights';
import LandingNavbar from '../components/landing/LandingNavbar';
import LandingPackages from '../components/landing/LandingPackages';
import LandingPortfolio from '../components/landing/LandingPortfolio';
import LandingProcess from '../components/landing/LandingProcess';
import LandingServices from '../components/landing/LandingServices';
import LandingTestimonials from '../components/landing/LandingTestimonials';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import {
  fetchHealthStatus,
  fetchPublicLandingData,
  fetchPublicServices,
  type HealthStatus,
} from '../services/dashboard.service';
import type { PublicLandingData } from '../types';

const DEFAULT_LANDING_DATA: PublicLandingData = {
  studio: {
    studioName: 'Deva Photography Studio',
    currencyCode: 'ETB',
    depositPercentage: 30,
    includedRevisionRounds: 2,
  },
  services: [],
  testimonials: [],
  metrics: {
    activeServicesCount: 0,
    activePackagesCount: 0,
    completedBookingsCount: 0,
    visibleTestimonialsCount: 0,
    averageRating: null,
  },
};

export default function HomePage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [landingData, setLandingData] = useState<PublicLandingData>(DEFAULT_LANDING_DATA);
  const [loadingLanding, setLoadingLanding] = useState(true);
  const [landingError, setLandingError] = useState(false);

  useEffect(() => {
    let active = true;

    fetchHealthStatus()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealthError(true);
      });

    fetchPublicLandingData()
      .then((data) => {
        if (active) {
          setLandingData(data);
          setLandingError(false);
        }
      })
      .catch(async () => {
        try {
          const services = await fetchPublicServices();
          if (active) {
            setLandingData((prev) => ({
              ...prev,
              services,
              metrics: {
                ...prev.metrics,
                activeServicesCount: services.length,
                activePackagesCount: services.reduce(
                  (sum, s) => sum + (s.packages?.length ?? 0),
                  0
                ),
              },
            }));
            setLandingError(false);
          }
        } catch {
          if (active) {
            setLandingData(DEFAULT_LANDING_DATA);
            setLandingError(true);
          }
        }
      })
      .finally(() => {
        if (active) setLoadingLanding(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const dashboardPath = user
    ? user.mustChangePassword
      ? '/change-password'
      : getRoleDashboardPath(user.role)
    : '/login';

  const bookNowPath = user
    ? user.mustChangePassword
      ? '/change-password'
      : user.role === 'CUSTOMER'
        ? '/customer/services'
        : dashboardPath
    : '/register';

  return (
    <div className="min-h-screen overflow-x-hidden bg-luxury-obsidian text-luxury-obsidian">
      {/* Section 1: Premium Navigation */}
      <LandingNavbar
        studioName={landingData.studio.studioName}
        user={user}
        dashboardPath={dashboardPath}
        bookNowPath={bookNowPath}
      />

      <main>
        {/* Section 2: Cinematic Hero */}
        <LandingHero studioName={landingData.studio.studioName} bookNowPath={bookNowPath} />

        {/* Section 3: Studio Highlights */}
        <LandingHighlights metrics={landingData.metrics} />

        {/* Section 4: Photography Services */}
        <LandingServices
          studio={landingData.studio}
          services={landingData.services}
          loading={loadingLanding}
          error={landingError}
          bookNowPath={bookNowPath}
        />

        {/* Section 5: Signature Portfolio */}
        <LandingPortfolio bookNowPath={bookNowPath} />

        {/* Section 6: About Deva Photography */}
        <LandingAbout studio={landingData.studio} bookNowPath={bookNowPath} />

        {/* Section 7: Photography Packages */}
        <LandingPackages
          studio={landingData.studio}
          services={landingData.services}
          loading={loadingLanding}
          bookNowPath={bookNowPath}
        />

        {/* Section 8: How Booking Works */}
        <LandingProcess studio={landingData.studio} bookNowPath={bookNowPath} />

        {/* Section 9: Customer Testimonials */}
        <LandingTestimonials
          studio={landingData.studio}
          testimonials={landingData.testimonials}
          metrics={landingData.metrics}
          loading={loadingLanding}
        />

        {/* Section 10: Frequently Asked Questions */}
        <LandingFaq studio={landingData.studio} bookNowPath={bookNowPath} />

        {/* Section 11 & 12: Contact Call-to-Action & Premium Footer */}
        <LandingContactFooter
          studio={landingData.studio}
          services={landingData.services}
          user={user}
          dashboardPath={dashboardPath}
          bookNowPath={bookNowPath}
          health={health}
          healthError={healthError}
        />
      </main>
    </div>
  );
}
