import { CheckCircle2, Clock, XCircle, AlertTriangle, ShieldAlert } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
  label?: string;
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const normalized = status.toLowerCase();
  const display = label || status;

  if (
    normalized === 'issued' ||
    normalized === 'approved' ||
    normalized === 'active' ||
    normalized === 'authentic' ||
    normalized === 'confirmed'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-[#16A34A] border border-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span className={label ? '' : 'capitalize'}>{display}</span>
      </span>
    );
  }

  if (normalized === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span className={label ? '' : 'capitalize'}>{display}</span>
      </span>
    );
  }

  if (normalized === 'revoked' || normalized === 'unavailable') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-50 text-amber-800 border border-amber-300 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
        <span className={label ? '' : 'capitalize'}>{display}</span>
      </span>
    );
  }

  if (
    normalized === 'rejected' ||
    normalized === 'suspended' ||
    normalized === 'invalid' ||
    normalized === 'reverted'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 text-[#DC2626] border border-red-200 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span className={label ? '' : 'capitalize'}>{display}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
      <span className={label ? '' : 'capitalize'}>{display}</span>
    </span>
  );
}
