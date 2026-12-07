import { useEffect, useState } from 'react';
import LandingAbout from '../components/landing/LandingAbout';
import LandingContactFooter from '../components/landing/LandingContactFooter';
import LandingHero from '../components/landing/LandingHero';
import LandingNavbar from '../components/landing/LandingNavbar';
import LandingPortfolio from '../components/landing/LandingPortfolio';
import LandingServices from '../components/landing/LandingServices';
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
    studioPhone: null,
    studioEmail: null,
    studioAddress: null,
    currencyCode: 'ETB',
    depositPercentage: 30,
    workingDays: [1, 2, 3, 4, 5, 6],
    workStartTime: '09:00',
    workEndTime: '18:00',
    defaultAppointmentDurationMinutes: 60,
    maxConcurrentBookings: 1,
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

  useEffect(() => {
    const targetId = window.location.hash.replace(/^#/, '');
    if (!targetId) return;
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
    return () => window.clearTimeout(timer);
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
    <div className="min-h-screen overflow-x-clip bg-luxury-obsidian text-luxury-obsidian">
      {/* 1. Navigation */}
      <LandingNavbar
        studioName={landingData.studio.studioName}
        user={user}
        dashboardPath={dashboardPath}
        bookNowPath={bookNowPath}
      />

      <main>
        {/* 2. Cinematic Hero */}
        <LandingHero studioName={landingData.studio.studioName} bookNowPath={bookNowPath} />

        {/* 3. About Deva Photography */}
        <LandingAbout studio={landingData.studio} bookNowPath={bookNowPath} />

        {/* 4. Photography Services */}
        <LandingServices
          studio={landingData.studio}
          services={landingData.services}
          loading={loadingLanding}
          error={landingError}
          user={user}
          dashboardPath={dashboardPath}
          bookNowPath={bookNowPath}
        />

        {/* 5. Creative Portfolio Gallery */}
        <LandingPortfolio bookNowPath={bookNowPath} />

        {/* 6. Final Booking Call-to-Action, 7. Contact & 8. Footer */}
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
