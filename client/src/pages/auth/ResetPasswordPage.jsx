import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2 } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { api, getErrorMessage } from '../../services/api.js';

const schema = z.object({
  token: z.string().min(20, 'Valid reset token is required'),
  newPassword: z
    .string()
    .min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Include an uppercase letter')
    .regex(/[a-z]/, 'Include a lowercase letter')
    .regex(/[0-9]/, 'Include a number'),
});

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [doneMsg, setDoneMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { token: params.get('token') || '', newPassword: '' },
  });

  async function onSubmit(values) {
    setErrorMsg('');
    try {
      const res = await api.post('/auth/reset-password', values);
      setDoneMsg(res.data?.data?.message || 'Password updated.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      title="Set New Password"
      subtitle="Enter your reset token and establish a strong new corporate password."
    >
      {doneMsg ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-[#303030] bg-[#151515] p-4 text-xs text-[#F6F0E7]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B91F35]" />
            <p>{doneMsg}</p>
          </div>
          <Link
            to="/login"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#B91F35] text-sm font-semibold text-[#FFFCF7]"
          >
            Sign In Now
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {errorMsg ? <p className="text-xs text-[#F7E3E5]">{errorMsg}</p> : null}
          <div className="space-y-1.5">
            <label htmlFor="reset-token" className="block text-[11px] font-semibold uppercase tracking-widest text-[#EDE4D9]/80">
              Reset Token
            </label>
            <input
              id="reset-token"
              type="text"
              {...register('token')}
              className="w-full rounded-xl border border-[#303030] bg-[#151515] px-3.5 py-2.5 font-mono text-xs text-[#FFFCF7] focus:border-[#B91F35] focus:outline-none"
            />
            {errors.token ? <p className="text-xs text-[#F7E3E5]">{errors.token.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-password" className="block text-[11px] font-semibold uppercase tracking-widest text-[#EDE4D9]/80">
              New Password
            </label>
            <input
              id="new-password"
              type="password"
              {...register('newPassword')}
              className="w-full rounded-xl border border-[#303030] bg-[#151515] px-3.5 py-2.5 text-sm text-[#FFFCF7] focus:border-[#B91F35] focus:outline-none"
            />
            {errors.newPassword ? <p className="text-xs text-[#F7E3E5]">{errors.newPassword.message}</p> : null}
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="h-11 w-full rounded-xl bg-[#B91F35] text-sm font-semibold text-[#FFFCF7] hover:bg-[#A3192D] disabled:opacity-50"
          >
            {isSubmitting ? 'Updating...' : 'Reset Password'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
