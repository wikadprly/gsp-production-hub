import { STATUSES } from "@/lib/constants";
import type { Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function Stepper({ status }: { status: Status }) {
  const current = STATUSES.indexOf(status);
  return (
    <div className="stepper">
      {STATUSES.map((s, i) => (
        <div className={`step ${i <= current ? "complete" : ""}`} key={s}>
          <div className="step-line" />
          <span>{i < current ? <Icon name="check" size={16} /> : i + 1}</span>
          <b>{s}</b>
        </div>
      ))}
    </div>
  );
}
