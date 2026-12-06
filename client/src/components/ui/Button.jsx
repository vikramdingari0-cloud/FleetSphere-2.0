import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-[#B91F35] text-[#FFFCF7] hover:bg-[#A3192D] active:bg-[#8F1428] border border-transparent',
  secondary: 'bg-[#151515] text-[#FFFCF7] hover:bg-[#202020] active:bg-[#303030] border border-transparent',
  outline: 'bg-[#FFFCF7] text-[#151515] border border-[#151515]/20 hover:bg-[#EDE4D9]',
  ghost: 'bg-transparent text-[#151515] hover:bg-[#EDE4D9]/70 border border-transparent',
  danger: 'bg-[#8F1428] text-[#FFFCF7] hover:bg-[#B91F35] border border-transparent',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs rounded-lg',
  md: 'h-10 px-4 text-sm rounded-xl',
  lg: 'h-11 px-5 text-sm rounded-xl',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold tracking-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91F35] disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}
