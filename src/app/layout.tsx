import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/app-provider";
import { AppFrame } from "@/components/app-frame";

import "./globals.css";

export const metadata: Metadata = {
  title: "GSP Apparel — Manajemen Pesanan & Produksi",
  description:
    "Web admin untuk memusatkan data pesanan, memantau status dan timeline produksi, serta memprioritaskan pesanan GSP Apparel.",
  icons: { icon: "/favicon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>
        <AppProvider>
          <AppFrame>{children}</AppFrame>
        </AppProvider>
      </body>
    </html>
  );
}
