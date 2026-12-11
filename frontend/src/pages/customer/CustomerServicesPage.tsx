import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarPlus, Camera, Clock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import PageHeader from '../../components/common/PageHeader';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import {
  createCustomerBooking,
  fetchPublicAvailability,
} from '../../services/booking.service';
import { fetchPublicServices } from '../../services/dashboard.service';
import type { PublicAvailabilityData, ServiceItem } from '../../types';

export default function CustomerServicesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [availability, setAvailability] = useState<PublicAvailabilityData | null>(null);
  const [loading, setLoading] = useState(true);

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [requestedDate, setRequestedDate] = useState('');
  const [requestedStartTime, setRequestedStartTime] = useState('');
  const [location, setLocation] = useState('');
  const [customerRequirements, setCustomerRequirements] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openBookModal = (svc: ServiceItem) => {
    setSelectedService(svc);
    setRequestedDate('');
    setRequestedStartTime('');
    setLocation('');
    setCustomerRequirements('');
    setBookingModalOpen(true);
  };

  useEffect(() => {
    Promise.all([fetchPublicServices(), fetchPublicAvailability().catch(() => null)])
      .then(([list, avail]) => {
        setServices(list);
        setAvailability(avail);
        const requestedServiceId = searchParams.get('serviceId');
        if (requestedServiceId) {
          const matched = list.find((s) => s.id === requestedServiceId);
          if (matched) {
            openBookModal(matched);
            setSearchParams({}, { replace: true });
          }
        }
      })
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    setSubmitting(true);
    try {
      const booking = await createCustomerBooking({
        serviceId: selectedService.id,
        requestedDate,
        requestedStartTime: requestedStartTime || null,
        location: location.trim() || null,
        customerRequirements: customerRequirements.trim() || null,
        bookingType: selectedService.basePrice ? 'STANDARD' : 'CUSTOM',
        submitImmediately: true,
      });
      toast.success(`Booking ${booking.bookingNumber} submitted for Admin approval!`);
      setBookingModalOpen(false);
      navigate('/customer/bookings');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Studio Catalogue"
          title="Photography Services"
          subtitle="Browse our available photography services, choose a preferred date and time, and submit a booking request."
        />

        {loading ? (
          <div className="studio-card flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
            Loading services…
          </div>
        ) : services.length === 0 ? (
          <EmptyState
            icon={Camera}
            title="No active services available yet"
            description="Check back soon once the studio publishes photography services."
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {services.map((svc) => (
              <div key={svc.id} className="studio-card p-6 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-serif text-xl font-bold text-studio-navy">
                      {svc.name}
                    </h2>
                    {svc.basePrice ? (
                      <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 border border-brand-200">
                        From ETB {svc.basePrice}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                        Custom Pricing
                      </span>
                    )}
                  </div>

                  {svc.description && (
                    <p className="mt-2 text-sm text-slate-600">{svc.description}</p>
                  )}

                  {svc.durationMinutes && (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-brand-500" />
                      Session duration: {svc.durationMinutes} minutes
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openBookModal(svc)}
                    className="studio-btn-gold text-xs"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    Request Booking
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        title={`Request Booking — ${selectedService?.name ?? ''}`}
        subtitle="No upfront payment or quantity needed. Our studio sets final pricing and sends your invoice after the photography session."
      >
        <form onSubmit={handleBook} className="space-y-4">
          {availability && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
              <p className="inline-flex items-center gap-1.5 font-semibold text-studio-navy">
                <Clock className="h-3.5 w-3.5 text-brand-500" />
                Studio Hours: {availability.workStartTime} – {availability.workEndTime} · Default{' '}
                {availability.defaultAppointmentDurationMinutes} mins
              </p>
              {availability.blockedDates.length > 0 && (
                <p className="text-[11px] text-rose-700">
                  Unavailable / holiday dates:{' '}
                  {availability.blockedDates
                    .slice(0, 6)
                    .map((b) => b.date)
                    .join(', ')}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Preferred Date *
              </label>
              <input
                type="date"
                required
                value={requestedDate}
                onChange={(e) => setRequestedDate(e.target.value)}
                className="studio-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Preferred Start Time
              </label>
              <input
                type="time"
                value={requestedStartTime}
                onChange={(e) => setRequestedStartTime(e.target.value)}
                className="studio-input mt-1"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Location / Venue
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Deva Studio or event venue address"
              className="studio-input mt-1"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Session Requirements &amp; Notes
            </label>
            <textarea
              rows={3}
              value={customerRequirements}
              onChange={(e) => setCustomerRequirements(e.target.value)}
              placeholder="Tell us about your event, preferred style, or deliverables…"
              className="studio-input mt-1"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBookingModalOpen(false)}
              className="studio-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-gold">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Booking Request
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
