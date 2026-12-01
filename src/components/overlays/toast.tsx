import { Icon } from "@/components/ui/icon";

export function Toast({ message, type }: { message: string; type: "success" | "error" }) {
  return (
    <div className={`toast ${type}`} role="status">
      <span>{type === "success" ? <Icon name="check" /> : "!"}</span>
      {message}
    </div>
  );
}
