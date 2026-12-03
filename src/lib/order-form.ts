import { isoFromNow } from "@/lib/format";
import type { PaymentStatusLabel } from "@/lib/types";

export type OrderFormValues = {
  customer: string;
  product: string;
  quantity: string;
  received: string;
  deadline: string;
  design: string;
  notes: string;
  unitPrice: string;
  paymentStatus: PaymentStatusLabel;
  estimatedDurationDays: string;
  aiParseLogId?: string;
};

export const blankOrderForm = (): OrderFormValues => ({
  customer: "",
  product: "",
  quantity: "",
  received: isoFromNow(0),
  deadline: "",
  design: "",
  notes: "",
  unitPrice: "",
  paymentStatus: "Belum Bayar",
  estimatedDurationDays: "",
});
