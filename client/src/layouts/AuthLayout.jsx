import authHero from '../assets/auth-hero.jpg';

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-[#151515] text-[#F6F0E7] lg:grid lg:grid-cols-12">
      {/* Left Cinematic Visual Panel */}
      <div className="relative hidden lg:col-span-7 lg:flex lg:flex-col lg:justify-between overflow-hidden bg-[#151515] p-12">
        <img
          src={authHero}
          alt="Luxury executive fleet vehicles in architectural obsidian studio"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#151515] via-[#151515]/55 to-[#151515]/40" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#B91F35] text-sm font-bold tracking-widest text-[#FFFCF7]">
            FS
          </div>
          <div>
            <p className="text-sm font-bold tracking-[0.26em] text-[#FFFCF7]">FLEETSPHERE</p>
            <p className="text-[10px] font-medium tracking-[0.22em] text-[#EDE4D9]/75">
              MOVE WITH PRECISION.
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <div className="mb-5 h-px w-16 bg-[#B91F35]" />
          <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight text-[#FFFCF7]">
            Precision Command for Modern Fleet Operations.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#EDE4D9]/80">
            Unified dispatch, driver readiness, geospatial telemetry, preventive maintenance, and
            audited financial governance across every branch and corridor.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-[#FFFCF7]/15 pt-6">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#EDE4D9]/60">Architecture</p>
              <p className="mt-1 text-sm font-semibold text-[#FFFCF7]">Multi-Tenant RBAC</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-[#EDE4D9]/60">Dispatch</p>
              <p className="mt-1 text-sm font-semibold text-[#FFFCF7]">Conflict-Safe Locks</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-[#EDE4D9]/60">Governance</p>
              <p className="mt-1 text-sm font-semibold text-[#FFFCF7]">Immutable Audit</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex min-h-screen flex-col justify-between bg-[#151515] px-6 py-10 sm:px-12 lg:col-span-5 lg:border-l lg:border-[#303030] lg:px-14">
        <div className="flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#B91F35] text-xs font-bold tracking-widest text-[#FFFCF7]">
              FS
            </div>
            <span className="text-xs font-bold tracking-[0.24em] text-[#FFFCF7]">FLEETSPHERE</span>
          </div>
          <span className="text-[10px] uppercase tracking-[0.2em] text-[#EDE4D9]/60">
            Move With Precision
          </span>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-8">
          <div className="rounded-2xl border border-[#303030] bg-[#202020] p-7 sm:p-9 shadow-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B91F35]">
              Enterprise Access
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#FFFCF7]">
              {title}
            </h2>
            {subtitle ? <p className="mt-1.5 text-xs leading-relaxed text-[#EDE4D9]/70">{subtitle}</p> : null}
            <div className="mt-6">{children}</div>
          </div>
        </div>

        <p className="text-center text-[11px] tracking-wider text-[#EDE4D9]/45">
          FLEETSPHERE 2.0 &bull; SECURE OPERATIONAL PLATFORM
        </p>
      </div>
    </div>
  );
}
