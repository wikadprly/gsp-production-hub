import { Icon } from "@/components/ui/icon";

export function Toast({
  message,
  type,
}: {
  message: string;
  type: "success" | "error" | "info";
}) {
  return (
    <div className={`toast ${type}`} role="status" aria-live="polite">
      <span>{type === "success" ? <Icon name="check" /> : type === "info" ? "i" : "!"}</span>
      {message}
    </div>
  );
}
