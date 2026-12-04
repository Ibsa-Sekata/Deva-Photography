import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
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
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label htmlFor="token" className="block text-sm font-semibold text-slate-700">
            Reset Token
          </label>
          <input
            id="token"
            type="text"
            placeholder="Paste reset token"
            className="studio-input mt-1.5 font-mono text-xs"
            {...register('token')}
          />
          {errors.token && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.token.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="newPassword" className="block text-sm font-semibold text-slate-700">
            New Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="newPassword"
              type={showPassword ? 'text' : 'password'}
              placeholder="Minimum 8 chars, upper/lower/digit"
              className="studio-input pr-10"
              {...register('newPassword')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.newPassword && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {errors.newPassword.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-semibold text-slate-700">
            Confirm New Password
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            placeholder="Re-enter new password"
            className="studio-input mt-1.5"
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className="studio-btn-gold w-full">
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

      <div className="mt-6 border-t border-slate-100 pt-5 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-studio-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}
