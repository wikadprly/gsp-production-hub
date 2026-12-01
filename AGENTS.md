# gsp-apparel

Web admin untuk Sistem Manajemen Pesanan dan Produksi GSP Apparel.
Stack: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4.

## Commands

```bash
pnpm install
pnpm dev        # next dev (http://localhost:3000)
pnpm build      # next build
pnpm start      # next start (produksi)
pnpm typecheck  # tsc --noEmit
pnpm format     # oxfmt
```

## Struktur

```
src/
  app/
    layout.tsx        # Root layout (metadata, import globals.css)
    page.tsx          # Entry route -> <AppShell/>
    globals.css       # Tailwind v4 + seluruh CSS aplikasi
  components/
    app-shell.tsx     # State aplikasi, auth gate, navigasi halaman
    auth/             # login
    layout/           # sidebar, mobile nav, header
    orders/           # tabel pesanan, empty state
    forms/            # order form, details editor, AI paste, paste names
    detail/           # finance card, order details, history
    overlays/         # guide, confirm, toast
    pages/            # dashboard, orders, finance, add, ai, detail, queue
    ui/               # icon, badges, page title, field, stepper, skeleton
  lib/
    types.ts          # Status, Risk, Page, Order, DetailRow, FinanceData
    constants.ts      # PRODUCTS, STATUSES
    format.ts         # tanggal, mata uang, daysUntil, demo clock
    finance.ts        # financeSummary, finance
    order-form.ts     # OrderFormValues + blankOrderForm
    mock-data.ts      # data pesanan sintetis
```

## Catatan

- `app-shell.tsx` dan `app/page.tsx` adalah client component. Navigasi antar halaman masih
  memakai state (`Page`), bukan route Next.js terpisah. Saat ini seluruh data bersifat mock
  (belum ada backend/DB).
- Gunakan path alias `@/` (dipetakan ke `src/`).
- Jangan memakai data pelanggan asli; gunakan data sintetis.
