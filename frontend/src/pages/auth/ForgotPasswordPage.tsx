import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Mail, MailCheck, Send } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import AuthLayout from '../../layouts/AuthLayout';
import { getApiErrorMessage } from '../../services/api';
import { forgotPasswordRequest } from '../../services/auth.service';
import { validateWithZod } from '../../utils/formValidation';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ defaultValues: { email: '' } });

  const onSubmit = async (values: ForgotValues) => {
    if (!validateWithZod(forgotSchema, values, setError)) {
      return;
    }

    try {
      const msg = await forgotPasswordRequest(values.email.trim().toLowerCase());
      setSubmittedMessage(msg);
      toast.success('Password reset request processed.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <AuthLayout
      title="Forgot Password"
      subtitle="Enter your account email and we will send a single-use password reset link."
      activeTab={null}
      cardWidth="md"
    >
      {submittedMessage ? (
        <div className="space-y-4">
          <div className="rounded-[12px] border border-emerald-300/40 bg-emerald-500/15 p-4 text-sm text-white/95 backdrop-blur-md">
            <div className="flex items-start gap-3">
              <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <p className="font-semibold text-white">Check your email</p>
                <p className="mt-1 leading-relaxed">{submittedMessage}</p>
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-white/25 bg-white/10 p-3.5 text-xs text-white/85 backdrop-blur-md">
            <strong className="text-white">Local testing note:</strong> In development (
            `MAIL_PROVIDER=dev_sink`), reset emails are written to{' '}
            <code className="rounded bg-white/15 px-1.5 py-0.5 text-[#F4DCAA]">
              backend/tmp/mail-outbox/emails.jsonl
            </code>
            .
          </div>

          <Link to="/reset-password" className="auth-btn-gold w-full">
            Enter Reset Token
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/90"
            >
              Email Address
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70"
                aria-hidden="true"
              />
              <input
                id="email"
                type="email"
                placeholder="Enter your email address"
                className="auth-input pl-10"
                {...register('email')}
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs font-medium text-rose-200">{errors.email.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="auth-btn-gold w-full">
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending instructions…
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Send Reset Instructions
              </>
            )}
          </button>
        </form>
      )}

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
