import { useState } from "react";
import { daysUntil } from "@/lib/format";
import type { Order, Risk, Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function RiskBadge({ risk, score }: { risk: Risk; score?: number }) {
  return (
    <span className={`badge risk-${risk.toLowerCase()}`}>
      <span className="badge-dot" />
      {risk}
      {typeof score === "number" ? ` (${score})` : ""}
    </span>
  );
}

export function AiLabel() {
  return <span className="ai-label">AI</span>;
}

export function RiskWithReason({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="risk-explain">
      <RiskBadge risk={order.risk} score={order.riskScore} />
      <button
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        Mengapa?
      </button>
      {open && (
        <div className="risk-popover" onClick={(event) => event.stopPropagation()}>
          <span>
            <Icon name="spark" size={15} /> Skor {order.riskScore}/100
          </span>
          <b>Alasan risiko {order.risk.toLowerCase()}</b>
          <p>
            {order.riskReason ||
              `Tenggat ${
                daysUntil(order.deadline) < 0
                  ? `terlewati ${Math.abs(daysUntil(order.deadline))} hari`
                  : `${daysUntil(order.deadline)} hari lagi`
              }, sisa ${order.remaining} pcs, estimasi sisa pengerjaan ${order.estimatedRemainingDays} hari.`}
          </p>
        </div>
      )}
    </div>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const key =
    status === "Pengajuan"
      ? "pending"
      : status === "Diterima"
        ? "new"
        : status === "Produksi"
          ? "progress"
          : status === "Selesai"
            ? "done"
            : status === "Dikirim Sebagian"
              ? "partial"
              : "sent";
  return <span className={`status-badge status-${key}`}>{status}</span>;
}

export function DeadlineBadge({ deadline }: { deadline: string }) {
  const days = daysUntil(deadline);
  const label =
    days < 0 ? `Terlambat ${Math.abs(days)} hari` : days === 0 ? "Hari ini" : `H-${days}`;
  const tone = days < 0 ? "overdue" : days <= 3 ? "urgent" : "safe";
  return <span className={`deadline-badge ${tone}`}>{label}</span>;
}

export function ProgressBar({ completed, total }: { completed: number; total: number }) {
  const percentage = total ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  return (
    <div className="progress-block">
      <div>
        <span style={{ width: `${percentage}%` }} />
      </div>
      <small>
        {completed}/{total} pcs selesai
      </small>
    </div>
  );
}
