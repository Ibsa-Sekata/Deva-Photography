import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, LogIn, Phone, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import AuthLayout from '../../layouts/AuthLayout';
import { getRoleDashboardPath, useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { validateWithZod } from '../../utils/formValidation';

const REMEMBER_IDENTIFIER_KEY = 'psms_remembered_login';

const loginFormSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(4, 'Please enter your phone number or email address.'),
  password: z.string().min(1, 'Password is required.'),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberLogin, setRememberLogin] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_IDENTIFIER_KEY));
    } catch {
      return false;
    }
  });

  const rawFrom =
    (location.state as { from?: string } | null)?.from ??
    searchParams.get('redirect') ??
    '';
  const safeRedirect =
    rawFrom.startsWith('/') && !rawFrom.startsWith('//') ? rawFrom : '';

  const redirectSuffix =
    safeRedirect && safeRedirect.startsWith('/customer')
      ? `?redirect=${encodeURIComponent(safeRedirect)}`
      : '';

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    defaultValues: { identifier: '', password: '' },
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_IDENTIFIER_KEY);
      if (saved) {
        setValue('identifier', saved);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [setValue]);

  const onSubmit = async (values: LoginFormValues) => {
    if (!validateWithZod(loginFormSchema, values, setError)) {
      return;
    }

    const rawIdentifier = values.identifier.trim();
    const isEmail = rawIdentifier.includes('@');

    try {
      const user = await login({
        ...(isEmail
          ? { email: rawIdentifier.toLowerCase() }
          : { phone: rawIdentifier }),
        identifier: rawIdentifier,
        password: values.password,
      });

      try {
        if (rememberLogin) {
          localStorage.setItem(REMEMBER_IDENTIFIER_KEY, rawIdentifier);
        } else {
          localStorage.removeItem(REMEMBER_IDENTIFIER_KEY);
        }
      } catch {
        // Ignore storage restrictions
      }

      if (user.mustChangePassword) {
        toast.warning('Please update your initial password before continuing.');
        navigate('/change-password', { replace: true });
        return;
      }

      toast.success(`Welcome back, ${user.fullName}!`);
      const rolePrefix = `/${user.role.toLowerCase()}`;
      if (safeRedirect && safeRedirect.startsWith(rolePrefix)) {
        navigate(safeRedirect, { replace: true });
      } else {
        navigate(getRoleDashboardPath(user.role), { replace: true });
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Invalid phone number/email or password.'));
    }
  };

  return (
    <AuthLayout
      title="Welcome Back"
      subtitle="Sign in with your phone number and password"
      activeTab="login"
      cardWidth="md"
      redirectSuffix={redirectSuffix}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="identifier"
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
          >
            Phone Number (or Studio Email)
          </label>
          <div className="relative mt-1.5">
            <Phone
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder="+251 9XX XXX XXX or email"
              className="auth-input pl-10"
              {...register('identifier')}
            />
          </div>
          {errors.identifier && (
            <p className="mt-1.5 text-xs font-medium text-rose-200">{errors.identifier.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90">
            Password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
              aria-hidden="true"
            />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Password"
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
            <p className="mt-1.5 text-xs font-medium text-rose-200">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-white/90">
            <input
              type="checkbox"
              checked={rememberLogin}
              onChange={(e) => setRememberLogin(e.target.checked)}
              className="h-4 w-4 rounded border-white/40 bg-white/15 accent-[#C8A46A]"
            />
            <span>Remember me</span>
          </label>

          <Link
            to="/forgot-password"
            className="font-medium text-[#F4DCAA] underline-offset-4 transition hover:text-white hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <button type="submit" disabled={isSubmitting} className="auth-btn-gold mt-2 w-full">
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in…
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" />
              Sign In
            </>
          )}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-white/65">
        <span className="h-px flex-1 bg-white/25" />
        <span>or</span>
        <span className="h-px flex-1 bg-white/25" />
      </div>

      <Link to={`/register${redirectSuffix}`} className="auth-btn-outline w-full">
        <UserPlus className="h-4 w-4 text-[#F4DCAA]" />
        Create a New Account
      </Link>

      <p className="mt-4 text-center text-xs text-white/80">
        New customer to Deva Photography?{' '}
        <Link
          to={`/register${redirectSuffix}`}
          className="font-semibold text-[#F4DCAA] underline-offset-4 transition hover:text-white hover:underline"
        >
          Register here
        </Link>
      </p>
    </AuthLayout>
  );
}
