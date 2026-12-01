import type { ReactNode } from "react";
import { STATUSES } from "@/lib/constants";
import type { Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function PageTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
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
  onChange,
  compact = false,
}: {
  value: Status;
  onChange: (status: Status) => void;
  compact?: boolean;
}) {
  return (
    <select
      aria-label="Ubah status pesanan"
      className={`status-select ${compact ? "compact" : ""}`}
      value={value}
      onChange={(e) => onChange(e.target.value as Status)}
    >
      {STATUSES.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}
