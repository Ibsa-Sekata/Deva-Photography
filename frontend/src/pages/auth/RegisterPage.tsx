import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  User,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import AuthLayout from '../../layouts/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { validateWithZod } from '../../utils/formValidation';

const registerFormSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(150),
    email: z.string().trim().email('Please enter a valid email address.').max(190),
    phone: z
      .string()
      .trim()
      .refine((v) => v === '' || (v.length >= 7 && v.length <= 30), {
        message: 'Phone number must be between 7 and 30 characters.',
      })
      .optional(),
    address: z.string().trim().max(255).optional(),
    preferredContactMethod: z.enum(['EMAIL', 'PHONE', 'WHATSAPP', '']).optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one digit.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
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
      email: '',
      phone: '',
      address: '',
      preferredContactMethod: 'EMAIL',
      password: '',
      confirmPassword: '',
    },
  });

  const passwordVal = watch('password') || '';
  const checks = [
    { label: 'At least 8 characters', ok: passwordVal.length >= 8 },
    { label: 'One uppercase letter', ok: /[A-Z]/.test(passwordVal) },
    { label: 'One lowercase letter', ok: /[a-z]/.test(passwordVal) },
    { label: 'One digit', ok: /[0-9]/.test(passwordVal) },
  ];

  const onSubmit = async (values: RegisterFormValues) => {
    if (!validateWithZod(registerFormSchema, values, setError)) {
      return;
    }

    try {
      const user = await registerCustomer({
        fullName: values.fullName.trim(),
        email: values.email.trim().toLowerCase(),
        ...(values.phone?.trim() && { phone: values.phone.trim() }),
        ...(values.address?.trim() && { address: values.address.trim() }),
        ...(values.preferredContactMethod && {
          preferredContactMethod: values.preferredContactMethod,
        }),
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
      subtitle="Join Deva Photography and start capturing beautiful memories."
      activeTab="register"
      cardWidth="lg"
      redirectSuffix={redirectSuffix}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {/* Full Name */}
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

        {/* Email & Phone */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
            >
              Email Address *
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
                aria-hidden="true"
              />
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="Enter your email address"
                className="auth-input pl-10"
                {...register('email')}
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs font-medium text-rose-200">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="phone"
              className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
            >
              Phone Number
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
        </div>

        {/* Address & Preferred Contact */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="address"
              className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
            >
              Address
            </label>
            <div className="relative mt-1.5">
              <MapPin
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
                aria-hidden="true"
              />
              <input
                id="address"
                type="text"
                autoComplete="street-address"
                placeholder="City / Sub-city"
                className="auth-input pl-10"
                {...register('address')}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="preferredContactMethod"
              className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
            >
              Preferred Contact
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
                aria-hidden="true"
              />
              <select
                id="preferredContactMethod"
                className="auth-input pl-10"
                {...register('preferredContactMethod')}
              >
                <option value="EMAIL" className="bg-[#221D18] text-white">
                  Email
                </option>
                <option value="PHONE" className="bg-[#221D18] text-white">
                  Phone
                </option>
                <option value="WHATSAPP" className="bg-[#221D18] text-white">
                  WhatsApp
                </option>
              </select>
            </div>
          </div>
        </div>

        {/* Password & Requirements Checklist */}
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
              placeholder="Create a password"
              className="auth-input pl-10 pr-11"
              {...register('password')}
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
          {errors.password && (
            <p className="mt-1 text-xs font-medium text-rose-200">{errors.password.message}</p>
          )}

          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {checks.map((c) => (
              <span
                key={c.label}
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                  c.ok ? 'text-[#F4DCAA]' : 'text-white/70'
                }`}
              >
                <Check className={`h-3.5 w-3.5 shrink-0 ${c.ok ? 'text-[#F4DCAA]' : 'text-white/50'}`} />
                {c.label}
              </span>
            ))}
          </div>
        </div>

        {/* Confirm Password */}
        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Confirm Password *
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Confirm your password"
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

        <button type="submit" disabled={isSubmitting} className="auth-btn-gold mt-2 w-full">
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account…
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Create Account
            </>
          )}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-white/65">
        <span className="h-px flex-1 bg-white/25" />
        <span>or</span>
        <span className="h-px flex-1 bg-white/25" />
      </div>

      <p className="text-center text-xs text-white/80">
        Already have an account?{' '}
        <Link
          to={`/login${redirectSuffix}`}
          className="font-semibold text-[#F4DCAA] underline-offset-4 transition hover:text-white hover:underline"
        >
          Sign in here
        </Link>
      </p>
    </AuthLayout>
  );
}
