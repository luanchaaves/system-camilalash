# OPERATION DIAMOND — SYSTEM AUDIT REPORT
**Projeto:** Camila Rodrigues Beauty Studio OS 2.0 (`system-camilalash`)  
**Branch:** `feature/beauty-studio-v2`  
**Base Auditada:** `161fa8e50d8a2c16329b11915fd9fea4b7952049`  
**Data:** 2026-12-17  

---

## 1. Reconciliação de Hotfixes Produtivos

| Hotfix | Arquivo | Causa Raiz | Correção Versionada | Status |
|---|---|---|---|---|
| **Hotfix 1** | `prisma/migrations/20261211000000_init/migration.sql` | Arquivo original em UTF-16 LE com BOM (`0xFF 0xFE`), impedindo leitura consistente em ambientes Linux/Prisma | Convertido para UTF-8 sem BOM com finais de linha LF preservando 100% do SQL aplicado | **PASS** |
| **Hotfix 2** | `server/routes/settings.routes.js` | Importava `authorizeRole` (inexistente) e passava array em vez de parâmetros rest | Corrigido para `authorize('OWNER', 'ADMIN', 'MANAGER')` e `authorize('OWNER', 'ADMIN')` + suporte a `.flat()` no middleware | **PASS** |

---

## 2. Problemas Críticos Encontrados e Resolvidos

### 2.1 Backend, Prisma & Contratos
1. **Enums Prisma inválidos em `appointments.routes.js`**: `'UNPAID'` e `'PARTIAL_PAID'` causavam crash no Prisma (`PaymentStatus` aceita `PENDING`, `DEPOSIT_PAID`, `FULLY_PAID`, `REFUNDED`). **Corrigido.**
2. **Desalinhamento de contrato Auth**: Backend retornava `{ token }` enquanto `auth.service.ts` e `apiClient.ts` liam `data.accessToken`, e `/auth/me` retornava `{ user }` enquanto frontend lia campos planos. **Corrigido em ambos os lados.**
3. **Desalinhamento de contrato Appointments**: Frontend enviava `total_amount`/`deposit_amount` em reais e chamava `PUT /appointments/:id` (404). **Corrigido** com `total_amount_cents`/`deposit_amount_cents`, `GET /:id`, `PUT /:id`, `PUT /:id/status`, `POST /:id/payments` e `POST /:id/refund`.
4. **Concorrência na Agenda**: `POST /api/appointments`, `PUT /api/appointments/:id` e `POST /api/public/book` agora utilizam `pg_advisory_xact_lock` transacional no PostgreSQL impedindo double-booking sob carga concorrente.
5. **Motor Financeiro**: `POST /api/appointments/:id/payments` agora executa leitura + validação + gravação atomicamente dentro de `prisma.$transaction` com `pg_advisory_xact_lock` e `idempotency_key`; rejeita valores negativos, não-inteiros e pagamentos acima do saldo devedor; conclusão de atendimento é 100% independente de criação automática de receita.
6. **Crash `prisma.whatsappAutomation`**: Corrigido para `prisma.whatsAppAutomation` em `integrations.routes.js` e `prisma/seed.js`.
7. **Assinatura `logAudit`**: Corrigidas todas as chamadas com argumentos deslocados (`settings.routes.js`, `integrations.routes.js`) e enums inválidos (`UPDATE_STATUS`, `RECORD_PAYMENT`).
8. **Duplicação API vs Worker**: Removida inicialização do worker dentro de `server/index.js`; `server/worker.js` agora roda isolado com healthcheck HTTP próprio (`:8090/health`) e graceful shutdown.

### 2.2 Frontend & Persistência Legada
1. **404s em `/api/db` observados ao vivo em `http://localhost:8181`**: Removido `storage.syncWithServer()` de `src/App.tsx`.
2. **Notificações & Busca Global (`Cmd+K`)**: Migrados de `localStorage`/`supabaseClient` para endpoints reais (`/api/notifications`, `/api/clients`, `/api/services`).
3. **Crashes em Runtime**:
   - `PublicBooking.tsx`: Renderizava objeto slot `{ start_time, time_label }` diretamente como filho React e enviava `HH:mm` no lugar de ISO datetime. **Corrigido.**
   - `Estoque.tsx`: Lia `res.item.quantity` enquanto backend retornava `{ updatedItem }` e enviava categorias em português fora do enum `InventoryCategory`. **Corrigido.**
   - `Prontuario.tsx`: Botão `"Ver Detalhes"` descartava estado; agora abre modal completo com exclusão segura. **Corrigido.**
4. **Integrações Simuladas Removidas**: Google Calendar e WhatsApp agora reportam honestamente `NOT_CONFIGURED` quando credenciais externas não estão definidas no servidor.
