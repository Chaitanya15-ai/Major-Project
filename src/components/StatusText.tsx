import { AlertTriangle, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';

export function StatusText({ status }: { status: string }) {
  const s = status.toLowerCase();

  if (
    s === 'operational' ||
    s === 'approved' ||
    s === 'closed' ||
    s === 'released' ||
    s === 'compliant' ||
    s === 'received_verified' ||
    s === 'low'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span className="capitalize">{s.replace(/_/g, ' ')}</span>
      </span>
    );
  }

  if (s === 'critical' || s === 'rejected' || s === 'high' || s === 'hold' || s === 'rework') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span className="capitalize">{s.replace(/_/g, ' ')}</span>
      </span>
    );
  }

  if (s === 'send_back') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
        <span>Sent Back</span>
      </span>
    );
  }

  if (s === 'warning' || s === 'medium' || s === 'action_required') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span className="capitalize">{s.replace(/_/g, ' ')}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span className="capitalize">{s.replace(/_/g, ' ')}</span>
    </span>
  );
}
