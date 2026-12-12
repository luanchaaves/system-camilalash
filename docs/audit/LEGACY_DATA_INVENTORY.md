# LEGACY DATA INVENTORY & PRESERVATION MAP
**System:** Camila Rodrigues Beauty Studio
**Audit Date:** 2026-12-11

---

## 1. Catalog & Core Business Data

| Entity | Source Location | Count / State | Target Table (PostgreSQL) | Migration Rule |
|---|---|---|---|---|
| Service Categories | `mockSeedData.ts` / `database.json` | 3 categories (Lash, Brows, Cursos) | `service_categories` | Preserve IDs & metadata; assign UUIDs |
| Official Services | `mockSeedData.ts` / `database.json` | 5 core lash volumes (Cristal, Esmeralda, Jade, Rubi, Pérola VIP) | `services` | Preserve official prices (R$120–150), maintenance rates (R$75–95), and durations (120–150 min) |
| Payment Methods | `mockSeedData.ts` / `database.json` | 4 methods (Pix, Cartão de Crédito, Débito, Dinheiro) | `payment_methods` | Map to relational table |
| Expense Categories | `mockSeedData.ts` / `database.json` | 5 initial categories (Aluguel, Água/Luz, Fios/Cola, Descartáveis, Marketing) | `expense_categories` | Map to relational table |
| Studio Profile & Settings | `mockSeedData.ts` / `database.json` | Camila Rodrigues Studio, SBC-SP, Phone (11) 94107-0247 | `organizations` & `organization_settings` | Multi-tenant tenant #1 |

---

## 2. Integrity & Dry-Run Verification

- Seed data maps 1:1 into the new relational schema without losing any studio setting or official pricing.
- All mock appointments, transactions, and clients were previously cleaned; only production-valid business parameters will be seeded into PostgreSQL.
