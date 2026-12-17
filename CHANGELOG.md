# Changelog — Camila Rodrigues Beauty Studio OS 2.0

## [2.1.0-diamond] — 2026-12-17 (Operation Diamond)

### Fixed (Hotfixes & Critical Bugs)
- **Hotfix 1:** Converted `prisma/migrations/20261211000000_init/migration.sql` from UTF-16 LE BOM to UTF-8 without BOM (LF).
- **Hotfix 2:** Fixed RBAC middleware import and invocation in `server/routes/settings.routes.js` (`authorize('OWNER', 'ADMIN', 'MANAGER')` and `authorize('OWNER', 'ADMIN')`).
- Fixed Prisma `PaymentStatus` enum mismatch (`UNPAID`/`PARTIAL_PAID` -> `PENDING`/`DEPOSIT_PAID`/`FULLY_PAID`/`REFUNDED`) in `appointments.routes.js`.
- Fixed Auth contract alignment (`accessToken` + `token`, `/auth/me` `{ user }`, `auth:unauthorized` event listener).
- Fixed Appointments contract alignment (`total_amount_cents`, `deposit_amount_cents`, `GET /:id`, `PUT /:id`, `PUT /:id/status`, `POST /:id/payments`, `POST /:id/refund`).
- Fixed runtime crashes in `PublicBooking.tsx` (slot object rendering & ISO datetime payload), `Estoque.tsx` (`res.item` & `InventoryCategory` enum), `Prontuario.tsx` (broken "Ver Detalhes" button), and `integrations.routes.js` (`prisma.whatsAppAutomation` casing).
- Removed legacy `storage.syncWithServer()` from `src/App.tsx` eliminating 404 errors on `/api/db`.
- Removed hardcoded login credentials from `src/pages/Login.tsx` and fake KPI/integration indicators across `Dashboard`, `Fidelidade`, `Relatorios`, `Sidebar`, and `Configuracoes`.

### Security & Concurrency
- Added PostgreSQL transactional advisory locks (`pg_advisory_xact_lock`) for double-booking prevention (`appointments.routes.js`, `publicBooking.routes.js`) and concurrent payment locking (`POST /api/appointments/:id/payments`).
- Added idempotency key support, overpayment/negative guards, and auditable refunds (`POST /api/appointments/:id/refund`).
- Fixed critical multi-tenant IDOR vulnerabilities in `lashChart.routes.js`, `publicBooking.routes.js`, `finance.routes.js`, `appointments.routes.js`, `services.routes.js`, and `inventory.routes.js`.
- Added DB revalidation for active user & organization in `authenticate` middleware, atomic refresh token rotation, and RBAC enforcement across business routes.
- Remediated all 5 CRITICAL production npm vulnerabilities (`npm audit fix` + `jspdf@4.2.1` + `jspdf-autotable@5.0.9`).
- Hardened `.gitignore`, `.dockerignore`, `docker-compose.prod.yml` (fail-fast required secrets, `127.0.0.1` binding, log rotation, `TZ=America/Sao_Paulo`, dedicated worker healthcheck), and `backup.sh`/`restore.sh` (SHA-256 + `gzip -t` + `pipefail` + 30-day retention).

### Added (UI/UX, Product & Quality Gate)
- Redesigned `Agenda.tsx` with Day Timeline View (08:00–20:00 + current time indicator), responsive Week Board, fixed Month View (`addMonths`/`subMonths`), Operational KPI Strip, and Slide-Over Detail Drawer with inline payment & refund management.
- Added full Mobile/Tablet Slide-Over Sidebar Drawer giving access to all 12 modules below `1024px`.
- Added luxury Light/Dark `.card`, `.input-field`, `.btn-primary`, `.btn-secondary` design tokens in `src/index.css` and expanded main layout to `max-w-[1600px]`.
- Added `/api/notifications` PostgreSQL-backed Notification & Operational Alert Center and connected `QuickSearchModal` (`Cmd+K`) to live APIs.
- Added idempotent official catalog seed (`prisma/seed.js`) preserving owner edits.
- Added real PostgreSQL 16 + Redis 7 integration test suite (`tests/integration/diamond.integration.mjs`), Playwright E2E responsive suite (`tests/e2e/diamond.e2e.spec.ts`), and upgraded `.github/workflows/ci.yml` & `release.yml` (GHCR).
