import { isoFromNow } from "@/lib/format";

export type OrderFormValues = {
  customer: string;
  product: string;
  quantity: string;
  received: string;
  deadline: string;
  design: string;
  notes: string;
  pricePerItem: string;
  materialCost: string;
  sewingCost: string;
  decorationCost: string;
  accessoriesCost: string;
  packingCost: string;
  otherCost: string;
  downPayment: string;
};
export const blankOrderForm = (): OrderFormValues => ({
  customer: "",
  product: "",
  quantity: "",
  received: isoFromNow(0),
  deadline: "",
  design: "",
  notes: "",
  pricePerItem: "",
  materialCost: "",
  sewingCost: "",
  decorationCost: "",
  accessoriesCost: "",
  packingCost: "",
  otherCost: "",
  downPayment: "",
});
