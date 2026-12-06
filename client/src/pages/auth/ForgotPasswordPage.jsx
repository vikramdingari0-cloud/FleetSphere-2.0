import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { api, getErrorMessage } from '../../services/api.js';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export function ForgotPasswordPage() {
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  async function onSubmit(values) {
    setErrorMsg('');
    try {
      const res = await api.post('/auth/forgot-password', values);
      setSubmittedMsg(res.data?.data?.message || 'Reset instructions issued if account exists.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      title="Password Recovery"
      subtitle="Request a secure time-limited reset link for your FleetSphere account."
    >
      {submittedMsg ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-[#303030] bg-[#151515] p-4 text-xs text-[#F6F0E7]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B91F35]" />
            <p className="leading-relaxed">{submittedMsg}</p>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#FFFCF7] hover:text-[#B91F35]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {errorMsg ? <p className="text-xs text-[#F7E3E5]">{errorMsg}</p> : null}
          <div className="space-y-1.5">
            <label htmlFor="reset-email" className="block text-[11px] font-semibold uppercase tracking-widest text-[#EDE4D9]/80">
              Account Email
            </label>
            <input
              id="reset-email"
              type="email"
              placeholder="name@company.com"
              {...register('email')}
              className="w-full rounded-xl border border-[#303030] bg-[#151515] px-3.5 py-2.5 text-sm text-[#FFFCF7] focus:border-[#B91F35] focus:outline-none"
            />
            {errors.email ? <p className="text-xs text-[#F7E3E5]">{errors.email.message}</p> : null}
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="h-11 w-full rounded-xl bg-[#B91F35] text-sm font-semibold text-[#FFFCF7] hover:bg-[#A3192D] disabled:opacity-50"
          >
            {isSubmitting ? 'Sending...' : 'Send Reset Instructions'}
          </button>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-xs text-[#EDE4D9]/70 hover:text-[#FFFCF7]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to login
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
