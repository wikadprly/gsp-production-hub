import { useState } from "react";
import { daysUntil } from "@/lib/format";
import type { Order, Risk, Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function RiskBadge({ risk }: { risk: Risk }) {
  return (
    <span className={`badge risk-${risk.toLowerCase()}`}>
      <span className="badge-dot" />
      {risk}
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
      <RiskBadge risk={order.risk} />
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
            <Icon name="spark" size={15} /> Dihitung oleh model
          </span>
          <b>Alasan skor {order.risk.toLowerCase()}</b>
          <p>
            Tenggat{" "}
            {daysUntil(order.deadline) < 0
              ? `terlewati ${Math.abs(daysUntil(order.deadline))} hari`
              : `${daysUntil(order.deadline)} hari lagi`}
            , sisa {order.remaining} pcs, kapasitas bordir 12 pcs per proses.
          </p>
        </div>
      )}
    </div>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const key =
    status === "Belum Dikerjakan"
      ? "new"
      : status === "Sedang Dikerjakan"
        ? "progress"
        : status === "Selesai"
          ? "done"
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
