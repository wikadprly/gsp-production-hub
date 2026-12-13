# gsp-production-hub

Web admin **decoupled** untuk Sistem Manajemen Pesanan dan Produksi **GSP Apparel** (Semarang).

## Arsitektur & Stack

> **Konfirmasi Stack:** Frontend menggunakan **Vite** (`frontend/`) dan Backend menggunakan **Express.js** (`backend/`) — **bukan Next.js**.

- **Frontend (`frontend/`):** **Vite** + React 19 + TypeScript + React Router v7 + Tailwind CSS v4 + **Axios**
- **Backend (`backend/`):** **Express.js** + TypeScript + **Joi** (schema validation) + **Axios** (integrasi Gen AI, WhatsApp Business Cloud API, & Data Science) + Prisma ORM
- **Database:** **PostgreSQL** (lokal & direkomendasikan **Supabase PostgreSQL** dengan dukungan ekstensi **pgvector** untuk pencarian semantik; tetap kompatibel dengan Neon)
- **Konvensi API:** RESTful berversi `/api/v1/*` (+ OpenAPI JSON di `/api/v1/docs`)
- **Deployment Free Tier:** Netlify / Cloudflare Pages (`frontend/`) + Render (`backend/` & `ai-service/`) + **Supabase** (PostgreSQL + pgvector)

## Commands

```bash
pnpm install
pnpm dev            # Jalankan Express API (4000) + Vite Frontend (5173) bersamaan
pnpm dev:backend    # Jalankan backend Express saja
pnpm dev:frontend   # Jalankan frontend Vite saja
pnpm build          # Build produksi backend & frontend
pnpm typecheck      # tsc --noEmit untuk backend & frontend
pnpm db:validate    # prisma validate
pnpm db:generate    # prisma generate
pnpm db:migrate     # prisma migrate dev
pnpm db:seed        # prisma db seed
```

## Struktur

```
backend/
  prisma/             # schema.prisma, migrations, seed.ts
  src/
    config/           # env.ts
    lib/              # prisma, auth, password, order-mapper, ai-service, risk-service, http-error, openapi
    middlewares/      # auth.middleware, validate.middleware (Joi), error.middleware
    validators/       # schemas.ts (Joi)
    routes/           # health, auth, products, dashboard, queue, orders, ai (/api/v1/*)
frontend/
  src/
    lib/              # api-client.ts (Axios), api.ts, types, constants, format, finance, order-form
    components/       # app-provider, app-frame, auth, layout, orders, forms, detail, overlays, pages, ui
docs/
  mockup-and-design.md
  api-contract.md
  deployment.md
```

## Catatan Penting

- Semua pemanggilan jaringan dari Frontend WAJIB melalui `frontend/src/lib/api-client.ts` (Axios) ke Express Backend `/api/v1/*`.
- `ai-service/` (FastAPI) melayani AI Order Parsing (`/parse-order`) dan model risiko (`/risk-score`) lewat satu `AI_SERVICE_URL`; WAJIB diakses melalui Backend (`backend/src/lib/ai-service.ts`, `backend/src/lib/risk-service.ts`), bukan langsung dari Frontend.
- Jangan memakai data pelanggan asli; gunakan data sintetis.
