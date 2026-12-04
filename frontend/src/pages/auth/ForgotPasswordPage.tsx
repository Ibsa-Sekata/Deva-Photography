import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, MailCheck, Send } from 'lucide-react';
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
    >
      {submittedMessage ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <div className="flex items-start gap-3">
              <MailCheck className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
              <div>
                <p className="font-semibold">Check your email</p>
                <p className="mt-1 leading-relaxed">{submittedMessage}</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
            <strong>Local testing note:</strong> In development (`MAIL_PROVIDER=dev_sink`),
            reset emails are written to{' '}
            <code className="rounded bg-slate-200 px-1 py-0.5">
              backend/tmp/mail-outbox/emails.jsonl
            </code>
            .
          </div>

          <Link to="/reset-password" className="studio-btn-gold w-full">
            Enter Reset Token
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-slate-700">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              className="studio-input mt-1.5"
              {...register('email')}
            />
            {errors.email && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="studio-btn-gold w-full">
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
