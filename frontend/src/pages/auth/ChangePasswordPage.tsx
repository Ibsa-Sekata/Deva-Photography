import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, KeyRound, Loader2, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import BrandLogo from '../../components/common/BrandLogo';
import DashboardLayout from '../../layouts/DashboardLayout';
import { getRoleDashboardPath, useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { changePasswordRequest } from '../../services/auth.service';
import { validateWithZod } from '../../utils/formValidation';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one digit.'),
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export default function ChangePasswordPage() {
  const { user, setSession, logout } = useAuth();
  const navigate = useNavigate();
  const [showPasswords, setShowPasswords] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  if (!user) return null;

  const isForced = user.mustChangePassword;

  const onSubmit = async (values: ChangePasswordValues) => {
    if (!validateWithZod(changePasswordSchema, values, setError)) {
      return;
    }

    try {
      const result = await changePasswordRequest({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });

      setSession(result.token, result.user);
      toast.success('Password updated! All previous sessions have been invalidated.');
      navigate(getRoleDashboardPath(result.user.role), { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to change password.'));
    }
  };

  const FormCard = (
    <div className="mx-auto max-w-lg">
      {isForced && (
        <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-bold">Required Initial Password Change</p>
              <p className="mt-1 leading-relaxed text-amber-800">
                For studio security, your account requires updating its initial password
                before you can access any protected studio pages.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="studio-card p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="font-serif text-2xl font-bold text-studio-navy">
            Change Password
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Signed in as <span className="font-semibold text-slate-700">{user.email}</span>.
            Updating your password immediately invalidates all prior active sessions.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="currentPassword"
              className="block text-sm font-semibold text-slate-700"
            >
              Current Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="currentPassword"
                type={showPasswords ? 'text' : 'password'}
                placeholder="Enter current password"
                className="studio-input pr-10"
                {...register('currentPassword')}
              />
              <button
                type="button"
                onClick={() => setShowPasswords((p) => !p)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
              >
                {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.currentPassword && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {errors.currentPassword.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="newPassword"
              className="block text-sm font-semibold text-slate-700"
            >
              New Password
            </label>
            <input
              id="newPassword"
              type={showPasswords ? 'text' : 'password'}
              placeholder="At least 8 chars, uppercase, lowercase, digit"
              className="studio-input mt-1.5"
              {...register('newPassword')}
            />
            {errors.newPassword && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {errors.newPassword.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-sm font-semibold text-slate-700"
            >
              Confirm New Password
            </label>
            <input
              id="confirmPassword"
              type={showPasswords ? 'text' : 'password'}
              placeholder="Confirm new password"
              className="studio-input mt-1.5"
              {...register('confirmPassword')}
            />
            {errors.confirmPassword && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button type="submit" disabled={isSubmitting} className="studio-btn-gold flex-1">
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating…
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Update Password
                </>
              )}
            </button>

            {isForced && (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/login');
                }}
                className="studio-btn-outline"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );

  // Forced change renders in a focused locked-down shell so sidebar routes aren't exposed
  if (isForced) {
    return (
      <div className="min-h-screen bg-studio-canvas px-4 py-10">
        <div className="mx-auto max-w-lg mb-8 flex justify-center">
          <BrandLogo variant="light" />
        </div>
        {FormCard}
      </div>
    );
  }

  return <DashboardLayout>{FormCard}</DashboardLayout>;
}
