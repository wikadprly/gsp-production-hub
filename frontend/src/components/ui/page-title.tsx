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
  const currentIndex = Math.max(0, STATUSES.indexOf(value));
  const forwardOptions = STATUSES.slice(currentIndex);
  const isFinal = currentIndex >= STATUSES.length - 1;

  return (
    <select
      aria-label={isFinal ? "Status akhir pesanan (Dikirim)" : "Ubah status pesanan ke tahap berikutnya"}
      title={
        isFinal
          ? "Pesanan sudah pada tahap akhir (Dikirim)"
          : "Pilih tahap produksi berikutnya (status tidak bisa mundur)"
      }
      className={`status-select ${compact ? "compact" : ""} ${isFinal ? "is-final" : ""}`}
      value={value}
      disabled={isFinal}
      onChange={(e) => {
        const next = e.target.value as Status;
        if (next !== value && STATUSES.indexOf(next) > currentIndex) {
          onChange(next);
        }
      }}
    >
      {forwardOptions.map((s) => (
        <option key={s} value={s} disabled={s === value}>
          {s === value ? s : `→ ${s}`}
        </option>
      ))}
    </select>
  );
}
