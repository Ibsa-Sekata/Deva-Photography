import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import AuthLayout from '../../layouts/AuthLayout';
import { getRoleDashboardPath, useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { validateWithZod } from '../../utils/formValidation';

const loginFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);

  const rawFrom =
    (location.state as { from?: string } | null)?.from ??
    searchParams.get('redirect') ??
    '';
  const safeRedirect =
    rawFrom.startsWith('/') && !rawFrom.startsWith('//') ? rawFrom : '';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    if (!validateWithZod(loginFormSchema, values, setError)) {
      return;
    }

    try {
      const user = await login({
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });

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
      toast.error(getApiErrorMessage(err, 'Invalid email or password.'));
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your Admin, Photographer, or Customer account."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="block text-sm font-semibold text-slate-700">
            Email Address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="studio-input mt-1.5"
            {...register('email')}
          />
          {errors.email && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-semibold text-slate-700">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              className="studio-input pr-10"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs font-medium text-rose-600">
              {errors.password.message}
            </p>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className="studio-btn-gold w-full">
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

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        New customer?{' '}
        <Link
          to={
            safeRedirect && safeRedirect.startsWith('/customer')
              ? `/register?redirect=${encodeURIComponent(safeRedirect)}`
              : '/register'
          }
          className="font-semibold text-brand-600 hover:text-brand-700"
        >
          Create a customer account
        </Link>
      </div>
    </AuthLayout>
  );
}
