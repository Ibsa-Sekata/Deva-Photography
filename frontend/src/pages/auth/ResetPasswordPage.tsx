import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import AuthLayout from '../../layouts/AuthLayout';
import { getApiErrorMessage } from '../../services/api';
import { resetPasswordRequest } from '../../services/auth.service';
import { validateWithZod } from '../../utils/formValidation';

const resetSchema = z
  .object({
    token: z.string().trim().min(16, 'Valid reset token is required.'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one digit.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

type ResetValues = z.infer<typeof resetSchema>;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    defaultValues: {
      token: searchParams.get('token') ?? '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: ResetValues) => {
    if (!validateWithZod(resetSchema, values, setError)) {
      return;
    }

    try {
      const msg = await resetPasswordRequest({
        token: values.token.trim(),
        newPassword: values.newPassword,
      });
      toast.success(msg);
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to reset password.'));
    }
  };

  return (
    <AuthLayout
      title="Reset Password"
      subtitle="Enter your single-use reset token and choose a new strong password."
      activeTab={null}
      cardWidth="md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="token"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Reset Token
          </label>
          <input
            id="token"
            type="text"
            placeholder="Paste reset token"
            className="auth-input mt-1.5 font-mono text-xs"
            {...register('token')}
          />
          {errors.token && (
            <p className="mt-1 text-xs font-medium text-rose-200">{errors.token.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="newPassword"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            New Password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="newPassword"
              type={showPassword ? 'text' : 'password'}
              placeholder="Minimum 8 chars, upper/lower/digit"
              className="auth-input pl-10 pr-11"
              {...register('newPassword')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-[12px] text-white/75 transition hover:text-[#F4DCAA] focus:outline-none focus-visible:text-[#F4DCAA]"
              aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.newPassword && (
            <p className="mt-1 text-xs font-medium text-rose-200">
              {errors.newPassword.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Confirm New Password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              placeholder="Re-enter new password"
              className="auth-input pl-10 pr-11"
              {...register('confirmPassword')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-[12px] text-white/75 transition hover:text-[#F4DCAA] focus:outline-none focus-visible:text-[#F4DCAA]"
              aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="mt-1 text-xs font-medium text-rose-200">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className="auth-btn-gold w-full">
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Updating password…
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              Reset Password
            </>
          )}
        </button>
      </form>

      <div className="mt-6 border-t border-white/20 pt-5 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-white/90 transition hover:text-[#F4DCAA]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}
