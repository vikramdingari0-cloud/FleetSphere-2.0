import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { useAuth } from '../../app/AuthContext.jsx';
import { getErrorMessage } from '../../services/api.js';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [showPw, setShowPw] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values) {
    setServerError('');
    try {
      await login(values);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err, 'Invalid credentials'));
    }
  }

  function fillRole(email) {
    setValue('email', email, { shouldValidate: true });
    setValue('password', 'FleetSphere@2026', { shouldValidate: true });
  }

  return (
    <AuthLayout
      title="Sign in to FleetSphere"
      subtitle="Enter your corporate credentials to access your role command center."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#B91F35] bg-[#8F1428]/25 px-3.5 py-2.5 text-xs text-[#F7E3E5]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91F35]" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-[11px] font-semibold uppercase tracking-widest text-[#EDE4D9]/80">
            Corporate Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="fleet@apexlogistics.io"
            {...register('email')}
            className="w-full rounded-xl border border-[#303030] bg-[#151515] px-3.5 py-2.5 text-sm text-[#FFFCF7] placeholder:text-[#EDE4D9]/35 focus:border-[#B91F35] focus:outline-none"
          />
          {errors.email ? <p className="text-xs text-[#F7E3E5]">{errors.email.message}</p> : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="block text-[11px] font-semibold uppercase tracking-widest text-[#EDE4D9]/80">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-[#EDE4D9]/70 underline-offset-4 hover:text-[#FFFCF7] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter password"
              {...register('password')}
              className="w-full rounded-xl border border-[#303030] bg-[#151515] px-3.5 py-2.5 pr-10 text-sm text-[#FFFCF7] placeholder:text-[#EDE4D9]/35 focus:border-[#B91F35] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#EDE4D9]/60 hover:text-[#FFFCF7]"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password ? <p className="text-xs text-[#F7E3E5]">{errors.password.message}</p> : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B91F35] text-sm font-semibold text-[#FFFCF7] transition-colors hover:bg-[#A3192D] active:bg-[#8F1428] disabled:opacity-50"
        >
          <span>{isSubmitting ? 'Authenticating...' : 'Authenticate & Enter'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <div className="mt-6 border-t border-[#303030] pt-4">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-[#EDE4D9]/55">
          Seeded Demo Accounts (Dev)
        </p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {[
            ['Super Admin', 'admin@fleetsphere.io'],
            ['Fleet Mgr', 'fleet@apexlogistics.io'],
            ['Branch Mgr', 'branch.sfo@apexlogistics.io'],
            ['Driver', 'driver.devon@apexlogistics.io'],
            ['Finance', 'finance@apexlogistics.io'],
          ].map(([label, email]) => (
            <button
              key={email}
              type="button"
              onClick={() => fillRole(email)}
              className="rounded-lg border border-[#303030] bg-[#151515] px-2.5 py-1.5 text-left text-[11px] text-[#EDE4D9]/85 transition-colors hover:border-[#B91F35] hover:text-[#FFFCF7]"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  );
}
