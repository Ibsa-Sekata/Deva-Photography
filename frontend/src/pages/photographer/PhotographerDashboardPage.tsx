import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  Images,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import { fetchPhotographerOverviewData } from '../../services/dashboard.service';
import type { PhotographyJobSummary } from '../../types';

export default function PhotographerDashboardPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<PhotographyJobSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchPhotographerOverviewData()
      .then((res) => {
        if (active) setJobs(res);
      })
      .catch((err) => {
        if (active) {
          toast.error(getApiErrorMessage(err, 'Failed to load assigned jobs.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const inProgressCount = jobs.filter(
    (j) => j.status === 'IN_PROGRESS' || j.status === 'EDITING'
  ).length;
  const reviewCount = jobs.filter(
    (j) => j.status === 'CUSTOMER_REVIEW' || j.status === 'REVISION'
  ).length;
  const completedCount = jobs.filter((j) => j.status === 'COMPLETED').length;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Visually distinct Photographer slate + amethyst hero */}
        <section className="relative overflow-hidden rounded-2xl bg-slate-900 text-white shadow-card">
          <img
            src="/images/camera-accent.jpg"
            alt="Photographer Studio Workspace"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-900/90 to-purple-950/50" />

          <div className="relative p-6 sm:p-8">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/40 bg-purple-500/20 px-3 py-1 text-xs font-semibold text-purple-200">
              <Camera className="h-3.5 w-3.5" />
              {user?.photographerProfile?.specialization || 'Photography & Editing Workspace'}
            </span>
            <h1 className="mt-3 font-serif text-2xl font-bold sm:text-3xl">
              Welcome back, {user?.fullName}!
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Review your assigned shoots, upload original and edited photographs, and
              process customer revision requests.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/photographer/jobs"
                className="inline-flex items-center gap-2 rounded-xl bg-studio-amethyst px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-purple-700"
              >
                Open Assigned Jobs
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/photographer/uploads"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                Upload &amp; Edit Photos
              </Link>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-studio-amethyst" />
            Loading your assigned jobs…
          </div>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Assigned Jobs"
                value={jobs.length}
                subtitle="Jobs assigned to you"
                icon={Briefcase}
                accent="purple"
              />
              <StatCard
                title="Shooting & Editing"
                value={inProgressCount}
                subtitle="Active production tasks"
                icon={Camera}
                accent="gold"
              />
              <StatCard
                title="Review & Revisions"
                value={reviewCount}
                subtitle="Awaiting customer or edits"
                icon={Clock}
                accent="navy"
              />
              <StatCard
                title="Completed Jobs"
                value={completedCount}
                subtitle="Delivered galleries"
                icon={CheckCircle2}
                accent="emerald"
              />
            </section>

            <section className="studio-card p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-serif text-lg font-bold text-studio-navy">
                    Your Assigned Photography Jobs
                  </h2>
                  <p className="text-xs text-slate-500">
                    You only see jobs explicitly assigned to your account.
                  </p>
                </div>
              </div>

              {jobs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center">
                  <Images className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    No jobs assigned yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    When the studio Admin assigns you to a confirmed booking, it will
                    appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-studio-navy">
                          {job.jobNumber} ·{' '}
                          <span className="font-normal text-slate-600">
                            {job.booking?.service?.name ?? 'Photography Session'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          Booking: {job.booking?.bookingNumber ?? '—'} ·{' '}
                          {job.booking?.location ?? 'Studio'}
                        </p>
                      </div>
                      <StatusBadge status={job.status} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
