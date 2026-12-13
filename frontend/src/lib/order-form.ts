import { isoFromNow } from "@/lib/format";
import type { PaymentStatusLabel } from "@/lib/types";

export type OrderFormValues = {
  customerId?: string;
  customer: string;
  customerContact?: string;
  product: string;
  quantity: string;
  received: string;
  deadline: string;
  design: string;
  notes: string;
  unitPrice: string;
  paymentStatus: PaymentStatusLabel;
  estimatedDurationDays: string;
  allowPartialDelivery?: boolean;
  aiParseLogId?: string;
};

export const blankOrderForm = (): OrderFormValues => ({
  customerId: "",
  customer: "",
  customerContact: "",
  product: "",
  quantity: "",
  received: isoFromNow(0),
  deadline: "",
  design: "",
  notes: "",
  unitPrice: "",
  paymentStatus: "Belum Bayar",
  estimatedDurationDays: "",
  allowPartialDelivery: false,
});
