import { Card } from './Card.jsx';

export function StatCard({ label, value, hint, icon: Icon, accent = false }) {
  return (
    <Card dark={accent} className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={`text-[11px] font-semibold uppercase tracking-widest ${
              accent ? 'text-[#EDE4D9]/75' : 'text-[#303030]/75'
            }`}
          >
            {label}
          </p>
          <p className="mt-2 font-display text-3xl font-bold tracking-tight tabular-nums">{value}</p>
          {hint ? (
            <p className={`mt-1.5 text-xs ${accent ? 'text-[#EDE4D9]/75' : 'text-[#303030]/70'}`}>{hint}</p>
          ) : null}
        </div>
        {Icon ? (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              accent ? 'bg-[#B91F35] text-[#FFFCF7]' : 'bg-[#EDE4D9] text-[#151515]'
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#151515]/10 pb-5">
      <div>
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B91F35]">{eyebrow}</p>
        ) : null}
        <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#151515]">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-[#303030]/80">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}
