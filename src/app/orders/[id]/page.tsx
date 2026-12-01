"use client";

import { useParams } from "next/navigation";
import { useApp } from "@/components/app-provider";
import { DetailPage } from "@/components/pages/detail-page";

export default function OrderDetailRoute() {
  const params = useParams<{ id: string }>();
  const { orders, navigate, statusChange, setDeleteOrder, updateDetails, updateFinance, notify } =
    useApp();

  const order = orders.find((item) => item.id === params.id);

  return (
    <DetailPage
      order={order}
      navigate={navigate}
      onStatus={statusChange}
      onDelete={setDeleteOrder}
      onDetails={updateDetails}
      onFinance={updateFinance}
      notify={notify}
    />
  );
}
