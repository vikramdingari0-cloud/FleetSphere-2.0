export function Input({ label, error, hint, className = '', id, ...props }) {
  const inputId = id || props.name;
  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={inputId} className="block text-xs font-semibold uppercase tracking-wider text-[#303030]">
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        className={`w-full rounded-xl border bg-[#FFFCF7] px-3.5 py-2.5 text-sm text-[#151515] placeholder:text-[#303030]/45 transition-colors focus:border-[#B91F35] focus:outline-none focus:ring-2 focus:ring-[#B91F35]/20 disabled:bg-[#EDE4D9]/60 ${
          error ? 'border-[#B91F35] bg-[#F7E3E5]/30' : 'border-[#151515]/20'
        } ${className}`}
        {...props}
      />
      {error ? <p className="text-xs font-medium text-[#8F1428]">{error}</p> : null}
      {!error && hint ? <p className="text-xs text-[#303030]/65">{hint}</p> : null}
    </div>
  );
}

export function Select({ label, error, children, className = '', id, ...props }) {
  const selectId = id || props.name;
  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={selectId} className="block text-xs font-semibold uppercase tracking-wider text-[#303030]">
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        className={`w-full rounded-xl border bg-[#FFFCF7] px-3.5 py-2.5 text-sm text-[#151515] transition-colors focus:border-[#B91F35] focus:outline-none focus:ring-2 focus:ring-[#B91F35]/20 disabled:bg-[#EDE4D9]/60 ${
          error ? 'border-[#B91F35]' : 'border-[#151515]/20'
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error ? <p className="text-xs font-medium text-[#8F1428]">{error}</p> : null}
    </div>
  );
}

export function Textarea({ label, error, className = '', id, rows = 3, ...props }) {
  const textareaId = id || props.name;
  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={textareaId} className="block text-xs font-semibold uppercase tracking-wider text-[#303030]">
          {label}
        </label>
      ) : null}
      <textarea
        id={textareaId}
        rows={rows}
        className={`w-full rounded-xl border bg-[#FFFCF7] px-3.5 py-2.5 text-sm text-[#151515] placeholder:text-[#303030]/45 transition-colors focus:border-[#B91F35] focus:outline-none focus:ring-2 focus:ring-[#B91F35]/20 ${
          error ? 'border-[#B91F35]' : 'border-[#151515]/20'
        } ${className}`}
        {...props}
      />
      {error ? <p className="text-xs font-medium text-[#8F1428]">{error}</p> : null}
    </div>
  );
}
