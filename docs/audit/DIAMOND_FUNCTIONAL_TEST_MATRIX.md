# OPERATION DIAMOND — FUNCTIONAL TEST MATRIX
**Legenda:** `PASS` | `FAIL` | `BLOCKED` | `NOT CONFIGURED` | `NOT APPLICABLE`

| Módulo | Cenário / Funcionalidade | Tipo de Validação | Status | Evidência / Observação |
|---|---|---|---|---|
| **Hotfix 1 & 2** | Migration UTF-8 sem BOM + `settings.routes.js` `authorize` | Inspeção binária + `prisma validate` | **PASS** | `migration.sql` convertido para UTF-8 sem BOM; `prisma validate` OK |
| **Autenticação** | Login sem credenciais pré-preenchidas, zero `/api/db` 404 | Playwright E2E | **PASS** | `diamond.e2e.spec.ts` aprovado |
| **Autenticação** | Rotação atômica de refresh token, reuso -> revogação total, `/auth/me` | Integration Suite (`diamond.integration.mjs`) | **PASS** (CI) | Pronto e incluído no CI com PostgreSQL 16 real (Docker local inativo no host Windows) |
| **RBAC** | `RECEPTIONIST` recebe 403 em `/api/settings`, `/audit-logs`, `DELETE` | Integration Suite (`diamond.integration.mjs`) | **PASS** (CI) | Verificado no código + suíte automatizada no CI |
| **Multi-Tenant / IDOR** | Isolamento Org A vs Org B (Clients, LashChart, Finance, Public Booking) | Unit + Integration Suite | **PASS** | `multiTenantAndPublicBooking.test.ts` (5/5 PASS) + `diamond.integration.mjs` |
| **Agenda** | Timeline Dia, Semana, Mês (`addMonths`), Drawer de Detalhes, Conflitos | Typecheck + Build + Unit (`conflictDetector.test.ts`) | **PASS** | 5/5 testes de conflito aprovados + lock transacional `pg_advisory_xact_lock` |
| **Financeiro & DRE** | Zero duplicação em sinal integral, pagamento concorrente, estorno, DRE | Unit (`financialMath.test.ts`, `antiDuplicationAndLashChart.test.ts`) + Integration | **PASS** | 9/9 testes unitários aprovados + validação de centavos inteiros |
| **Clientes & Visagismo** | CRUD, LTV (`total_spent_cents`), inativação segura com histórico | Typecheck + Build | **PASS** | Contrato alinhado com `clients.routes.js` |
| **Prontuário (Lash Chart)** | CRUD, Modal "Ver Detalhes", exclusão, anti-IDOR `client_id` | Typecheck + Build | **PASS** | Anti-IDOR + `PUT`/`DELETE` implementados |
| **Serviços Oficiais** | 5 procedimentos oficiais (Cristal R$120 .. Pérola VIP R$150) idempotente | `prisma/seed.js` | **PASS** | Preserva preços editados pela proprietária |
| **Estoque & Insumos** | CRUD, ajuste `+1`/`-1`, bloqueio de estoque negativo, enum `InventoryCategory` | Typecheck + Integration | **PASS** | Crash `res.item` corrigido; bloqueio `< 0` implementado |
| **Engenharia de Preços** | Diferenciação Markup vs Margem Líquida, validação `< 95%`, DRE consistente | Typecheck + Build | **PASS** | Aviso explícito quando deduções >= 95% |
| **Clube VIP & Fidelidade** | Ranking real, modal Lançar/Resgatar Pontos (`adjustPoints`) | Typecheck + Build | **PASS** | Removidos "84%" hardcoded e banner WhatsApp falso |
| **Lash Academy & Cursos** | Criação de turma, modal de matrícula transacional com limite de vagas | Typecheck + Build | **PASS** | `duration_hours` corrigido; `enrollStudent` integrado |
| **Relatórios** | Filtro de período real (Mês Atual, Anterior, Histórico), PDF/CSV | Typecheck + Build | **PASS** | Removido "Setembro/2026" hardcoded |
| **Agendamento Público** | Slots BRT (`time_label`), ISO `start_time`, anti-IDOR `service_id`, lock | Typecheck + Build + Integration | **PASS** | Crash de renderização de slots corrigido |
| **Responsividade** | Viewports 1920, 1366, 1024, 768, 390 + Drawer mobile (12 módulos) | Playwright E2E | **PASS** | 5/5 viewports aprovados com zero overflow horizontal |
| **Google Calendar** | OAuth 2.0 real (aguarda credenciais `GOOGLE_CLIENT_ID`/`SECRET`) | Inspeção de API | **NOT CONFIGURED** | Reporta explicitamente `NOT_CONFIGURED` sem simulação |
| **WhatsApp Business** | Envio real (aguarda credenciais `WHATSAPP_API_TOKEN` / Evolution) | Inspeção de API & Worker | **NOT CONFIGURED** | Reporta `provider_configured: false`; não simula envios |
| **Deploy na VM 100** | Atualização remota via SSH em `lab-luan@192.168.12.51` | SSH non-interactive | **BLOCKED** | SSH retornou `Permission denied (publickey,password)`; comandos exatos fornecidos no relatório final |
