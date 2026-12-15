# AGENTS.md

Panduan kerja untuk coding agent yang mengubah proyek ini.

## Project Overview

GSP Apparel Production Hub (`gsp-production-hub`) adalah web app decoupled untuk operasional GSP Apparel:
- `frontend/`: Vite + React 19 + TypeScript (landing publik + admin panel)
- `backend/`: Express + TypeScript + Prisma + PostgreSQL (REST API `/api/v1/*`)
- `ai-service/`: FastAPI (Gemini parsing/laporan + scikit-learn risk scoring)

Scope aktif: manajemen pesanan/pelanggan/produksi, AI parsing, risk scoring, antrean, laporan. Tidak ada integrasi WhatsApp/vector search di scope ini.

## Structure

- `frontend/src/App.tsx` — routing (`/` publik, `/admin/login`, guarded `/admin/*`, redirect legacy)
- `frontend/src/components/` — UI, admin shell, pages
- `frontend/src/lib/` — API client (Axios, cookie session), types, mappers
- `backend/src/routes/` — endpoint `/api/v1/*`
- `backend/src/services/` — business logic (order state machine, risk/AI/report orchestration)
- `backend/src/validators/schemas.ts` — Joi schemas
- `backend/prisma/` — schema, migrations, seed
- `ai-service/app/` — FastAPI routers/services/schemas

## Commands

```bash
# backend
cd backend && pnpm dev
cd backend && pnpm build
cd backend && pnpm db:generate && pnpm db:migrate && pnpm db:seed

# frontend
cd frontend && pnpm dev
cd frontend && pnpm build

# ai-service
cd ai-service && uvicorn app.main:app --reload --port 8000
cd ai-service && python -m compileall -q app
```

## Conventions

- Bahasa UI/error ke user: Indonesia. Kode/identifier: English.
- Jangan tambah dependency tanpa alasan jelas; cek pemakaian existing dulu.
- Jangan commit secret/.env. `AUTH_SECRET` wajib kuat di production (divalidasi backend).
- Pertahankan pemisahan route publik (`/`) vs admin (`/admin/*` + guard login).
- Auth FE berbasis cookie httpOnly (`withCredentials`), bukan token localStorage/sessionStorage.
- Backend adalah pintu tunggal ke DB dan ke ai-service; frontend tidak memanggil ai-service langsung.
- Jangan ubah file docs untracked milik user kecuali diminta.

## Safety

- Jangan commit/push kecuali diminta eksplisit.
- Hindari perintah destruktif git (`reset --hard`, checkout paksa) tanpa permintaan.
- Untuk SQL destruktif/migrasi berisiko, konfirmasi dulu.

## Verification

Sebelum selesai, jalankan yang relevan:
- `cd frontend && npx tsc --noEmit`
- `cd backend && npx tsc --noEmit`
- `cd ai-service && python -m compileall -q app`
- bila ada env test: `cd ai-service && python -m pytest -q`
