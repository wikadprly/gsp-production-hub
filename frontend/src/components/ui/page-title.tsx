import type { ReactNode } from "react";
import { evaluateNextStatusGuard, getNextManualStatus } from "@/lib/order-rules";
import type { Order, Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function PageTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: number;
  icon: string;
  tone: string;
}) {
  return (
    <div className="card stat-card">
      <div className={`stat-icon ${tone}`}>
        <Icon name={icon} />
      </div>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <span> pesanan</span>
      </div>
    </div>
  );
}

export function SelectStatus({
  value,
  order,
  onChange,
  compact = false,
}: {
  value: Status;
  order?: Order;
  onChange: (status: Status) => void;
  compact?: boolean;
}) {
  const guard = order
    ? evaluateNextStatusGuard(order)
    : { nextStatus: getNextManualStatus(value), allowed: true, blockers: [] as string[] };
  const isLocked = !guard.nextStatus || !guard.allowed;
  const title = !guard.nextStatus
    ? value === "Dikirim"
      ? "Terkirim penuh"
      : "Perbarui via Catat Pengiriman di Detail Pesanan"
    : !guard.allowed
      ? `Syarat ${guard.nextStatus}: ${guard.blockers.join(" · ")}`
      : `Lanjut ke ${guard.nextStatus}`;

  return (
    <select
      aria-label={title}
      title={title}
      className={`status-select ${compact ? "compact" : ""} ${isLocked ? "is-final" : ""}`}
      value={value}
      disabled={isLocked}
      onChange={(e) => {
        const next = e.target.value as Status;
        if (next === guard.nextStatus && guard.allowed) {
          onChange(next);
        }
      }}
    >
      <option value={value}>{value}</option>
      {guard.nextStatus && guard.allowed && (
        <option value={guard.nextStatus}>→ {guard.nextStatus}</option>
      )}
    </select>
  );
}
