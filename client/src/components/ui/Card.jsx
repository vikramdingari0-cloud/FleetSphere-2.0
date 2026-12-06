export function Card({ children, className = '', dark = false }) {
  return (
    <div
      className={`rounded-2xl border transition-shadow ${
        dark
          ? 'border-[#303030] bg-[#151515] text-[#F6F0E7]'
          : 'border-[#151515]/10 bg-[#FFFCF7] text-[#151515] shadow-[0_1px_2px_rgba(21,21,21,0.04)]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-[#151515]/8 px-6 py-4 ${className}`}>
      <div>
        <h3 className="text-base font-semibold tracking-tight">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-xs text-[#303030]/75">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
