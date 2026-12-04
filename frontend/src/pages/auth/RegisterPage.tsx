import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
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
      title="Create Customer Account"
      subtitle="Register to request bookings, view quotations, upload bank receipts, and access your photo galleries."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label htmlFor="fullName" className="block text-sm font-semibold text-slate-700">
            Full Name *
          </label>
          <input
            id="fullName"
            type="text"
            placeholder="Abebe Bikila"
            className="studio-input mt-1"
            {...register('fullName')}
          />
          {errors.fullName && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.fullName.message}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-slate-700">
              Email Address *
            </label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              className="studio-input mt-1"
              {...register('email')}
            />
            {errors.email && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="phone" className="block text-sm font-semibold text-slate-700">
              Phone Number
            </label>
            <input
              id="phone"
              type="tel"
              placeholder="+251911223344"
              className="studio-input mt-1"
              {...register('phone')}
            />
            {errors.phone && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.phone.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="address" className="block text-sm font-semibold text-slate-700">
              Address
            </label>
            <input
              id="address"
              type="text"
              placeholder="City / Sub-city"
              className="studio-input mt-1"
              {...register('address')}
            />
          </div>

          <div>
            <label
              htmlFor="preferredContactMethod"
              className="block text-sm font-semibold text-slate-700"
            >
              Preferred Contact
            </label>
            <select
              id="preferredContactMethod"
              className="studio-input mt-1"
              {...register('preferredContactMethod')}
            >
              <option value="EMAIL">Email</option>
              <option value="PHONE">Phone</option>
              <option value="WHATSAPP">WhatsApp</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-semibold text-slate-700">
            Password *
          </label>
          <div className="relative mt-1">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Create a strong password"
              className="studio-input pr-10"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.password.message}</p>
          )}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {checks.map((c) => (
              <span
                key={c.label}
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                  c.ok ? 'text-emerald-600' : 'text-slate-400'
                }`}
              >
                <Check className="h-3 w-3" />
                {c.label}
              </span>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-semibold text-slate-700">
            Confirm Password *
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            placeholder="Re-enter password"
            className="studio-input mt-1"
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
              Creating account…
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Create Customer Account
            </>
          )}
        </button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link
          to={
            safeCustomerRedirect
              ? `/login?redirect=${encodeURIComponent(safeCustomerRedirect)}`
              : '/login'
          }
          className="font-semibold text-brand-600 hover:text-brand-700"
        >
          Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
