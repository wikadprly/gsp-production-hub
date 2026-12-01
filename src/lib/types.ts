export type Status = "Belum Dikerjakan" | "Sedang Dikerjakan" | "Selesai" | "Dikirim";
export type Risk = "Rendah" | "Sedang" | "Tinggi";
export type Page = "dashboard" | "orders" | "finance" | "add" | "ai" | "detail" | "queue";

export type FinanceData = {
  pricePerItem: number;
  materialCost: number;
  sewingCost: number;
  decorationCost: number;
  accessoriesCost: number;
  packingCost: number;
  otherCost: number;
  downPayment: number;
  paid: number;
};

export type DetailRow = {
  id: string;
  name: string;
  size: string;
  sleeve: "Pendek" | "Panjang";
  nameTag: string;
  logo: string;
  extra: string;
  notes: string;
  uncertain?: boolean;
};

export type Order = {
  id: string;
  customer: string;
  product: string;
  quantity: number;
  remaining: number;
  received: string;
  deadline: string;
  status: Status;
  risk: Risk;
  design: string;
  notes?: string;
  details: DetailRow[];
  history: { from: Status | null; to: Status; at: string }[];
  finance?: FinanceData;
};
