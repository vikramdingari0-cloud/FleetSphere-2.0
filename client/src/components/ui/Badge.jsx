import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Wrench,
} from 'lucide-react';

const STATUS_STYLES = {
  AVAILABLE: { cls: 'bg-[#FFFCF7] text-[#151515] border-[#151515]/25', icon: CheckCircle2 },
  ACTIVE: { cls: 'bg-[#151515] text-[#F6F0E7] border-[#151515]', icon: Activity },
  ON_TRIP: { cls: 'bg-[#B91F35] text-[#FFFCF7] border-[#8F1428]', icon: Activity },
  IN_PROGRESS: { cls: 'bg-[#B91F35] text-[#FFFCF7] border-[#8F1428]', icon: Activity },
  ASSIGNED: { cls: 'bg-[#202020] text-[#FFFCF7] border-[#303030]', icon: Clock },
  SCHEDULED: { cls: 'bg-[#EDE4D9] text-[#151515] border-[#151515]/20', icon: Clock },
  PLANNED: { cls: 'bg-[#EDE4D9] text-[#303030] border-[#151515]/15', icon: Clock },
  UNDER_REVIEW: { cls: 'bg-[#EDE4D9] text-[#151515] border-[#151515]/25', icon: Clock },
  UNDER_INVESTIGATION: { cls: 'bg-[#EDE4D9] text-[#151515] border-[#B91F35]/40', icon: AlertTriangle },
  SUBMITTED: { cls: 'bg-[#FFFCF7] text-[#303030] border-[#151515]/25', icon: Clock },
  COMPLETED: { cls: 'bg-[#151515] text-[#FFFCF7] border-[#151515]', icon: CheckCircle2 },
  APPROVED: { cls: 'bg-[#151515] text-[#FFFCF7] border-[#151515]', icon: CheckCircle2 },
  RESOLVED: { cls: 'bg-[#151515] text-[#FFFCF7] border-[#151515]', icon: CheckCircle2 },
  CLOSED: { cls: 'bg-[#303030] text-[#F6F0E7] border-[#303030]', icon: CheckCircle2 },
  MAINTENANCE: { cls: 'bg-[#F7E3E5] text-[#8F1428] border-[#B91F35]/40', icon: Wrench },
  REPORTED: { cls: 'bg-[#F7E3E5] text-[#8F1428] border-[#B91F35]/40', icon: ShieldAlert },
  REJECTED: { cls: 'bg-[#F7E3E5] text-[#8F1428] border-[#B91F35]', icon: Ban },
  CANCELLED: { cls: 'bg-[#EDE4D9] text-[#303030]/75 border-[#151515]/15 line-through', icon: Ban },
  INACTIVE: { cls: 'bg-[#EDE4D9] text-[#303030]/75 border-[#151515]/15', icon: Ban },
  SUSPENDED: { cls: 'bg-[#F7E3E5] text-[#8F1428] border-[#B91F35]', icon: Ban },
  TERMINATED: { cls: 'bg-[#F7E3E5] text-[#8F1428] border-[#8F1428]', icon: Ban },
  RETIRED: { cls: 'bg-[#303030]/15 text-[#303030] border-[#303030]/20', icon: Ban },
  CRITICAL: { cls: 'bg-[#8F1428] text-[#FFFCF7] border-[#8F1428]', icon: ShieldAlert },
  HIGH: { cls: 'bg-[#B91F35] text-[#FFFCF7] border-[#8F1428]', icon: AlertTriangle },
  MEDIUM: { cls: 'bg-[#F7E3E5] text-[#8F1428] border-[#B91F35]/40', icon: AlertTriangle },
  LOW: { cls: 'bg-[#EDE4D9] text-[#151515] border-[#151515]/15', icon: Clock },
};

export function Badge({ status, label, className = '' }) {
  const key = String(status || '').toUpperCase();
  const cfg = STATUS_STYLES[key] || {
    cls: 'bg-[#EDE4D9] text-[#151515] border-[#151515]/20',
    icon: Clock,
  };
  const Icon = cfg.icon;
  const text = label || String(status || 'UNKNOWN').replaceAll('_', ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${cfg.cls} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{text}</span>
    </span>
  );
}
