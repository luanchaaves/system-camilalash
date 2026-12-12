# ARCHITECTURE DECISION RECORDS (ADR) — BEAUTY STUDIO OS 2.0
**Project:** Camila Rodrigues Beauty Studio
**Status:** Approved by CTO & Principal Architect

---

## ADR-001: Modular Monolith vs Microservices
- **Decision:** Build as a structured, modular monolith with distinct frontend (`src/`), backend API (`server/`), asynchronous workers (`server/worker.js`), and database layer (`prisma/schema.prisma`).
- **Rationale:** Minimizes operational complexity on a single dedicated Proxmox VM, enables atomic database transactions, avoids distributed network latency, and lowers memory overhead while keeping clear domain boundaries ready for SaaS scaling.

## ADR-002: PostgreSQL with Prisma ORM & Integer-Cents Financial Math
- **Decision:** Use PostgreSQL 16 as the single source of truth managed via Prisma ORM. Store all monetary amounts in integer cents (`amount_cents: Int`) or exact `Decimal(12,2)`.
- **Rationale:** Eliminates floating-point rounding errors in revenue/expense calculations and ensures ACID guarantees during simultaneous appointment creations.

## ADR-003: Redis + BullMQ for Background Queues
- **Decision:** Use Redis with BullMQ for WhatsApp messaging queues, automated 24h/2h appointment reminders, Google Calendar reconciliation, and async webhook processing.
- **Rationale:** Decouples user-facing HTTP request/response loops from external third-party API latency and network failures.

## ADR-004: Dual Luxury Design System & PWA
- **Decision:** Implement both **Champagne Editorial** (warm light mode with gold/pearl palette) and **Obsidian Luxury** (deep dark mode with champagne accents) powered by Tailwind CSS tokens, with complete PWA service worker and mobile viewport optimizations.
- **Rationale:** Aligns with the high-end beauty studio brand identity (`camilarodriguesbeauty.netlify.app`) while providing snappy mobile operation for the Lash Designer during appointments.

## ADR-005: Proxmox Dedicated VM & Cloudflare Tunnel
- **Decision:** Deploy on a dedicated Proxmox VM (`vm-camilalash-prod`) using Docker Compose, isolated behind an encrypted Cloudflare Tunnel (`camilalash.luanchaves.com.br`) without opening direct inbound firewall ports.
- **Rationale:** Protects against DDoS and public IP scanning while delivering fast TLS termination and WAF edge caching.
