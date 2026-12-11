import { Badge } from "@/components/ui/badge";
import { cn } from "cn";

type BadgeVariantKey =
  | "present"
  | "absent"
  | "open"
  | "completed"
  | "qr"
  | "manual"
  | "warning"
  | "good";

const BADGE_STYLES: Record<BadgeVariantKey, { label: string; className: string }> = {
  present: {
    label: "Present",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  absent: {
    label: "Absent",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
  open: {
    label: "Open",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  completed: {
    label: "Completed",
    className: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  qr: {
    label: "QR Check-In",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
  manual: {
    label: "Manual",
    className: "border-slate-200 bg-slate-100 text-slate-700",
  },
  warning: {
    label: "Below 75%",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
  good: {
    label: "Good Standing",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
};

export function StatusBadge({
  status,
  customLabel,
  className,
}: {
  status: BadgeVariantKey;
  customLabel?: string;
  className?: string;
}) {
  const config = BADGE_STYLES[status];
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", config.className, className)}
    >
      {customLabel ?? config.label}
    </Badge>
  );
}
