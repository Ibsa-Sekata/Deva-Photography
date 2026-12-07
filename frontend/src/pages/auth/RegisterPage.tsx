import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Phone,
  Send,
  User,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import AuthLayout from '../../layouts/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { validateWithZod } from '../../utils/formValidation';

const registerFormSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(150),
  phone: z
    .string()
    .trim()
    .min(7, 'Phone number must be at least 7 digits.')
    .max(30, 'Phone number is too long.'),
  telegramUsername: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@+/, '').toLowerCase())
    .refine((v) => /^[a-z0-9_]{5,32}$/.test(v), {
      message: 'Telegram username must be 5–32 characters (letters, numbers, underscores).',
    }),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters.')
    .max(128, 'Password is too long.'),
});

type RegisterFormValues = z.infer<typeof registerFormSchema>;

export default function RegisterPage() {
  const { register: registerCustomer } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);

  const rawRedirect =
    searchParams.get('redirect') ??
    (location.state as { from?: string } | null)?.from ??
    '';
  const safeCustomerRedirect =
    rawRedirect.startsWith('/customer') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '';
  const redirectSuffix = safeCustomerRedirect
    ? `?redirect=${encodeURIComponent(safeCustomerRedirect)}`
    : '';

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    defaultValues: {
      fullName: '',
      phone: '',
      telegramUsername: '',
      password: '',
    },
  });

  const passwordVal = watch('password') || '';
  const hasMinLength = passwordVal.length >= 6;

  const onSubmit = async (values: RegisterFormValues) => {
    if (!validateWithZod(registerFormSchema, values, setError)) {
      return;
    }

    const cleanedTelegram = values.telegramUsername.trim().replace(/^@+/, '').toLowerCase();

    try {
      const user = await registerCustomer({
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        telegramUsername: cleanedTelegram,
        password: values.password,
      });

      toast.success(`Welcome to Deva Photography, ${user.fullName}!`);
      navigate(safeCustomerRedirect || '/customer', { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Registration failed.'));
    }
  };

  return (
    <AuthLayout
      title="Create Your Account"
      subtitle="Join Deva Photography — quick 4-field sign up to book & receive photos on Telegram."
      activeTab="register"
      cardWidth="md"
      redirectSuffix={redirectSuffix}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {/* 1. Full Name */}
        <div>
          <label
            htmlFor="fullName"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Full Name *
          </label>
          <div className="relative mt-1.5">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="fullName"
              type="text"
              autoComplete="name"
              placeholder="Enter your full name"
              className="auth-input pl-10"
              {...register('fullName')}
            />
          </div>
          {errors.fullName && (
            <p className="mt-1 text-xs font-medium text-rose-200">{errors.fullName.message}</p>
          )}
        </div>

        {/* 2. Phone Number */}
        <div>
          <label
            htmlFor="phone"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Phone Number *
          </label>
          <div className="relative mt-1.5">
            <Phone
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+251 9XX XXX XXX"
              className="auth-input pl-10"
              {...register('phone')}
            />
          </div>
          {errors.phone && (
            <p className="mt-1 text-xs font-medium text-rose-200">{errors.phone.message}</p>
          )}
        </div>

        {/* 3. Telegram Username */}
        <div>
          <label
            htmlFor="telegramUsername"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Telegram Username *
          </label>
          <div className="relative mt-1.5">
            <Send
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="telegramUsername"
              type="text"
              autoComplete="username"
              placeholder="@username or username"
              className="auth-input pl-10"
              {...register('telegramUsername')}
            />
          </div>
          <p className="mt-1 text-[11px] text-white/70">
            Used by our studio team to send your completed photos directly on Telegram.
          </p>
          {errors.telegramUsername && (
            <p className="mt-1 text-xs font-medium text-rose-200">
              {errors.telegramUsername.message}
            </p>
          )}
        </div>

        {/* 4. Password */}
        <div>
          <label
            htmlFor="password"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Password *
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 6 characters"
              className="auth-input pl-10 pr-11"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-[12px] text-white/75 transition hover:text-[#F4DCAA] focus:outline-none focus-visible:text-[#F4DCAA]"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs font-medium text-rose-200">{errors.password.message}</p>
          )}

          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px]">
            <Check
              className={`h-3.5 w-3.5 shrink-0 ${
                hasMinLength ? 'text-emerald-300' : 'text-white/40'
              }`}
            />
            <span className={hasMinLength ? 'text-emerald-200' : 'text-white/75'}>
              Minimum 6 characters
            </span>
          </div>
        </div>

        <button type="submit" disabled={isSubmitting} className="auth-btn-gold w-full">
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account…
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Create Customer Account
            </>
          )}
        </button>

        <p className="pt-1 text-center text-xs text-white/80">
          Already registered?{' '}
          <Link
            to={`/login${redirectSuffix}`}
            className="font-semibold text-[#F4DCAA] underline-offset-4 transition hover:text-white hover:underline"
          >
            Sign in with Phone
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
