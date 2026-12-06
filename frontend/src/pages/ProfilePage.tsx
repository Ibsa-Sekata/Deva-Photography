import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { KeyRound, Loader2, Save, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage, notifyNavigationLoadError } from '../services/api';
import { getMyProfileRequest, updateMyProfileRequest } from '../services/auth.service';
import { validateWithZod } from '../utils/formValidation';

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(150),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || (v.length >= 7 && v.length <= 30), {
      message: 'Phone must be 7–30 characters.',
    })
    .optional(),
  address: z.string().trim().max(255).optional(),
  preferredContactMethod: z.string().trim().max(30).optional(),
  specialization: z.string().trim().max(150).optional(),
  bio: z.string().trim().max(2000).optional(),
  availabilityNotes: z.string().trim().max(1000).optional(),
});

type ProfileValues = z.infer<typeof profileSchema>;

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [loadingProfile, setLoadingProfile] = useState(true);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>();

  useEffect(() => {
    let active = true;
    getMyProfileRequest()
      .then((me) => {
        if (!active) return;
        reset({
          fullName: me.fullName,
          phone: me.phone ?? '',
          address: me.customerProfile?.address ?? '',
          preferredContactMethod: me.customerProfile?.preferredContactMethod ?? 'EMAIL',
          specialization: me.photographerProfile?.specialization ?? '',
          bio: me.photographerProfile?.bio ?? '',
          availabilityNotes: me.photographerProfile?.availabilityNotes ?? '',
        });
      })
      .catch((err) => notifyNavigationLoadError(err, 'Failed to load profile.'))
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [reset]);

  if (!user) return null;

  const onSubmit = async (values: ProfileValues) => {
    if (!validateWithZod(profileSchema, values, setError)) {
      return;
    }

    try {
      await updateMyProfileRequest({
        fullName: values.fullName.trim(),
        phone: values.phone?.trim() || null,
        ...(user.role === 'CUSTOMER' && {
          address: values.address?.trim() || null,
          preferredContactMethod: values.preferredContactMethod?.trim() || null,
        }),
        ...(user.role === 'PHOTOGRAPHER' && {
          specialization: values.specialization?.trim() || null,
          bio: values.bio?.trim() || null,
          availabilityNotes: values.availabilityNotes?.trim() || null,
        }),
      });
      await refreshUser();
      toast.success('Profile updated successfully.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update profile.'));
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-bold text-studio-navy">My Profile</h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your personal contact information and role-specific studio details.
            </p>
          </div>
          <Link to="/change-password" className="studio-btn-outline">
            <KeyRound className="h-4 w-4" />
            Change Password
          </Link>
        </div>

        <div className="studio-card p-6 sm:p-8">
          {loadingProfile ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-500" />
              Loading profile…
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-studio-navy text-brand-400">
                  <UserIcon className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-base font-bold text-studio-navy">{user.fullName}</p>
                  <p className="text-sm text-slate-500">
                    {user.email} ·{' '}
                    <span className="font-semibold text-brand-600">{user.role}</span>
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="fullName" className="block text-sm font-semibold text-slate-700">
                    Full Name
                  </label>
                  <input id="fullName" className="studio-input mt-1.5" {...register('fullName')} />
                  {errors.fullName && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {errors.fullName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="phone" className="block text-sm font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <input id="phone" className="studio-input mt-1.5" {...register('phone')} />
                  {errors.phone && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {errors.phone.message}
                    </p>
                  )}
                </div>
              </div>

              {user.role === 'CUSTOMER' && (
                <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100">
                  <div>
                    <label htmlFor="address" className="block text-sm font-semibold text-slate-700">
                      Address
                    </label>
                    <input id="address" className="studio-input mt-1.5" {...register('address')} />
                  </div>
                  <div>
                    <label
                      htmlFor="preferredContactMethod"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Preferred Contact Method
                    </label>
                    <select
                      id="preferredContactMethod"
                      className="studio-input mt-1.5"
                      {...register('preferredContactMethod')}
                    >
                      <option value="EMAIL">Email</option>
                      <option value="PHONE">Phone</option>
                      <option value="WHATSAPP">WhatsApp</option>
                    </select>
                  </div>
                </div>
              )}

              {user.role === 'PHOTOGRAPHER' && (
                <div className="space-y-4 pt-2 border-t border-slate-100">
                  <div>
                    <label
                      htmlFor="specialization"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Specialization
                    </label>
                    <input
                      id="specialization"
                      placeholder="e.g., Wedding, Studio Portraits, Events"
                      className="studio-input mt-1.5"
                      {...register('specialization')}
                    />
                  </div>
                  <div>
                    <label htmlFor="bio" className="block text-sm font-semibold text-slate-700">
                      Bio
                    </label>
                    <textarea
                      id="bio"
                      rows={3}
                      className="studio-input mt-1.5"
                      {...register('bio')}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="availabilityNotes"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Availability Notes
                    </label>
                    <textarea
                      id="availabilityNotes"
                      rows={2}
                      className="studio-input mt-1.5"
                      {...register('availabilityNotes')}
                    />
                  </div>
                </div>
              )}

              <div className="pt-2">
                <button type="submit" disabled={isSubmitting} className="studio-btn-gold">
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving changes…
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save Profile
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
