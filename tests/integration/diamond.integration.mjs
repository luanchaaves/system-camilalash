// ========================================================================
// OPERATION DIAMOND — REAL POSTGRESQL + REDIS + EXPRESS INTEGRATION SUITE
// Tests: Auth, Refresh Rotation, RBAC, Multi-Tenant IDOR, Concurrency,
//        Financial Zero-Duplication, Inventory, Public Booking & Integrations
// ========================================================================

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import bcrypt from 'bcryptjs';
import prisma from '../../server/lib/prisma.js';

const PORT = process.env.PORT || '8189';
const BASE_URL = `http://127.0.0.1:${PORT}`;

let serverProc = null;

async function waitForHealth(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server failed to become healthy within timeout');
}

async function api(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // non-json
  }
  return { status: res.status, data: json };
}

async function runTests() {
  console.log('🚀 Starting Express server for Operation Diamond Integration Suite...');
  serverProc = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT,
      NODE_ENV: 'test',
      TZ: 'America/Sao_Paulo',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stderr.on('data', (d) => process.stderr.write(`[API_ERR] ${d}`));

  const health = await waitForHealth();
  assert.equal(health.status, 'healthy', 'Healthcheck must return healthy');
  assert.equal(health.database, 'connected', 'Healthcheck must report connected database');
  console.log('✅ 1. Backend Boot & /health probe passed');

  // Ensure unauthenticated protection
  const unauthSettings = await api('/api/settings');
  assert.equal(unauthSettings.status, 401, '/api/settings must reject unauthenticated requests');
  const unauthClients = await api('/api/clients');
  assert.equal(unauthClients.status, 401, '/api/clients must reject unauthenticated requests');
  console.log('✅ 2. Unauthenticated endpoints strictly return 401');

  // Setup isolated test tenants & users in DB
  const ts = Date.now();
  const pwdHash = await bcrypt.hash('Diamond@2026!', 10);

  const orgA = await prisma.organization.findUnique({ where: { slug: 'camilalash' } });
  assert.ok(orgA, 'Seeded organization camilalash must exist');

  const ownerA = await prisma.user.create({
    data: {
      organization_id: orgA.id,
      email: `owner_a_${ts}@test.local`,
      full_name: 'Owner Test A',
      password_hash: pwdHash,
      role: 'OWNER',
      is_active: true,
    },
  });

  const recepA = await prisma.user.create({
    data: {
      organization_id: orgA.id,
      email: `recep_a_${ts}@test.local`,
      full_name: 'Receptionist Test A',
      password_hash: pwdHash,
      role: 'RECEPTIONIST',
      is_active: true,
    },
  });

  const orgB = await prisma.organization.create({
    data: {
      name: `Other Studio B ${ts}`,
      slug: `other-studio-b-${ts}`,
      is_active: true,
    },
  });

  const ownerB = await prisma.user.create({
    data: {
      organization_id: orgB.id,
      email: `owner_b_${ts}@test.local`,
      full_name: 'Owner Test B',
      password_hash: pwdHash,
      role: 'OWNER',
      is_active: true,
    },
  });

  // 3. Auth, Refresh Rotation & Reuse Detection
  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: ownerA.email, password: 'WrongPassword123' },
  });
  assert.equal(badLogin.status, 401, 'Invalid password must return 401');

  const loginA = await api('/api/auth/login', {
    method: 'POST',
    body: { email: ownerA.email, password: 'Diamond@2026!' },
  });
  assert.equal(loginA.status, 200);
  assert.ok(loginA.data.accessToken && loginA.data.refreshToken);
  const tokenA = loginA.data.accessToken;
  const refreshA1 = loginA.data.refreshToken;

  const meRes = await api('/api/auth/me', { token: tokenA });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.data.user.email, ownerA.email);

  // Rotate refresh token
  const rot1 = await api('/api/auth/refresh', { method: 'POST', body: { refreshToken: refreshA1 } });
  assert.equal(rot1.status, 200);
  assert.ok(rot1.data.accessToken && rot1.data.refreshToken);

  // Reuse revoked refreshA1 -> must fail 401 and revoke all sessions
  const reuse = await api('/api/auth/refresh', { method: 'POST', body: { refreshToken: refreshA1 } });
  assert.equal(reuse.status, 401, 'Reused refresh token must return 401');

  // Re-login fresh for subsequent tests
  const loginA2 = await api('/api/auth/login', {
    method: 'POST',
    body: { email: ownerA.email, password: 'Diamond@2026!' },
  });
  const freshTokenA = loginA2.data.accessToken;
  console.log('✅ 3. Auth, /me, Refresh Rotation & Reuse Detection passed');

  // 4. RBAC (RECEPTIONIST & FINANCIAL) & Inactive User Enforcement
  const financialA = await prisma.user.create({
    data: {
      organization_id: orgA.id,
      email: `financial_a_${ts}@test.local`,
      full_name: 'Financial Test A',
      password_hash: pwdHash,
      role: 'FINANCIAL',
      is_active: true,
    },
  });
  const loginFin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: financialA.email, password: 'Diamond@2026!' },
  });
  assert.equal(loginFin.status, 200);
  const finToken = loginFin.data.accessToken;

  const finEntryOk = await api('/api/finance/entries', {
    method: 'POST',
    token: finToken,
    body: { description: `Entrada RBAC FINANCIAL ${ts}`, amount: 100, idempotency_key: `fin_rbac_${ts}` },
  });
  assert.equal(finEntryOk.status, 201, 'FINANCIAL role must be authorized to create financial entries');
  const finAuditBlocked = await api('/api/settings/audit-logs', { token: finToken });
  assert.equal(finAuditBlocked.status, 403, 'FINANCIAL role must get 403 on audit logs');

  // Cleanup financial test entry
  await prisma.financialEntry.delete({ where: { id: finEntryOk.data.id } });
  await prisma.user.delete({ where: { id: financialA.id } });

  const loginRecep = await api('/api/auth/login', {
    method: 'POST',
    body: { email: recepA.email, password: 'Diamond@2026!' },
  });
  assert.equal(loginRecep.status, 200);
  const recepToken = loginRecep.data.accessToken;

  const recepAudit = await api('/api/settings/audit-logs', { token: recepToken });
  assert.equal(recepAudit.status, 403, 'RECEPTIONIST must get 403 on audit logs');

  const recepSettingsPut = await api('/api/settings', {
    method: 'PUT',
    token: recepToken,
    body: { name: 'Hacked Name' },
  });
  assert.equal(recepSettingsPut.status, 403, 'RECEPTIONIST must get 403 on PUT /api/settings');

  // Deactivate receptionist and verify immediate rejection
  await prisma.user.update({ where: { id: recepA.id }, data: { is_active: false } });
  const deactivatedCall = await api('/api/clients', { token: recepToken });
  assert.equal(deactivatedCall.status, 401, 'Deactivated user token must immediately return 401');
  console.log('✅ 4. RBAC (403) & Immediate Inactive User Revocation (401) passed');

  // 5. Multi-Tenant Isolation & Anti-IDOR
  const loginB = await api('/api/auth/login', {
    method: 'POST',
    body: { email: ownerB.email, password: 'Diamond@2026!' },
  });
  const tokenB = loginB.data.accessToken;

  const clientB = await api('/api/clients', {
    method: 'POST',
    token: tokenB,
    body: { full_name: 'Secret Client B', phone: `1198888${String(ts).slice(-4)}`, whatsapp: `1198888${String(ts).slice(-4)}` },
  });
  assert.equal(clientB.status, 201);

  const serviceB = await api('/api/services', {
    method: 'POST',
    token: tokenB,
    body: { name: 'Secret Service B', price: 200, duration_minutes: 90, is_public_booking: true },
  });
  assert.equal(serviceB.status, 201);

  // Org A tries to read Org B client -> 404
  const crossClient = await api(`/api/clients/${clientB.data.id}`, { token: freshTokenA });
  assert.equal(crossClient.status, 404, 'Org A must not read Org B client');

  // Org A tries to create LashChart using Org B client_id (CRITICAL IDOR) -> 404
  const crossLash = await api('/api/lash-charts', {
    method: 'POST',
    token: freshTokenA,
    body: { client_id: clientB.data.id, mapping_style: 'CAT_EYE', curve: 'D', thickness: '0.07' },
  });
  assert.equal(crossLash.status, 404, 'Org A must not create LashChart for Org B client');

  // Public booking on camilalash tries to book Org B service_id -> 404
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  futureDate.setUTCHours(14, 0, 0, 0);
  const crossPublic = await api('/api/public/book', {
    method: 'POST',
    body: {
      service_id: serviceB.data.id,
      client_name: 'Hacker',
      client_phone: '11911112222',
      start_time: futureDate.toISOString(),
    },
  });
  assert.equal(crossPublic.status, 404, 'Public booking must reject foreign tenant service_id');
  console.log('✅ 5. Multi-Tenant Isolation & Anti-IDOR passed');

  // 6. Scheduling Concurrency (20 simultaneous requests for exact same slot -> 1x 201, 19x 409)
  const servicesRes = await api('/api/services', { token: freshTokenA });
  assert.equal(servicesRes.status, 200);
  const perolaService = servicesRes.data.services.find((s) => s.name === 'Volume Pérola VIP') || servicesRes.data.services[0];
  assert.ok(perolaService, 'Official service must exist');

  const clientA = await api('/api/clients', {
    method: 'POST',
    token: freshTokenA,
    body: { full_name: 'Cliente Teste Diamond', phone: `1197777${String(ts).slice(-4)}`, whatsapp: `1197777${String(ts).slice(-4)}` },
  });
  assert.equal(clientA.status, 201);

  const slotStart = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  slotStart.setUTCHours(13, 0, 0, 0); // 10:00 BRT
  const slotEnd = new Date(slotStart.getTime() + 120 * 60000);

  const concurrentResults = await Promise.all(
    Array.from({ length: 20 }, () =>
      api('/api/appointments', {
        method: 'POST',
        token: freshTokenA,
        body: {
          client_id: clientA.data.id,
          service_id: perolaService.id,
          appointment_type: 'APPLICATION',
          start_time: slotStart.toISOString(),
          end_time: slotEnd.toISOString(),
          duration_minutes: 120,
          total_amount_cents: 15000,
          deposit_amount_cents: 15000,
        },
      })
    )
  );
  const createdCount = concurrentResults.filter((r) => r.status === 201).length;
  const conflictCount = concurrentResults.filter((r) => r.status === 409).length;
  assert.equal(createdCount, 1, `Expected exactly 1 created appointment under 20x concurrency, got ${createdCount}`);
  assert.equal(conflictCount, 19, `Expected exactly 19 conflicts (409) under 20x concurrency, got ${conflictCount}`);
  console.log('✅ 6. Scheduling Concurrency (20 parallel -> 1x 201, 19x 409) passed');

  // 7. Financial Engine Zero-Duplication & Payment Independence
  const fullPaidApp = concurrentResults.find((r) => r.status === 201).data;
  assert.equal(fullPaidApp.payment_status, 'FULLY_PAID');
  assert.equal(fullPaidApp.remaining_cents, 0);

  // Complete fully-paid R$150 appointment -> must generate 0 additional financial entries
  const comp1 = await api(`/api/appointments/${fullPaidApp.id}/status`, {
    method: 'PUT',
    token: freshTokenA,
    body: { status: 'COMPLETED' },
  });
  assert.equal(comp1.status, 200);
  const entriesAfterFull = await prisma.financialEntry.findMany({ where: { appointment_id: fullPaidApp.id } });
  assert.equal(entriesAfterFull.length, 1, 'Fully-paid appointment completion must NOT duplicate revenue');
  assert.equal(entriesAfterFull[0].amount_cents, 15000);

  // Partial deposit R$50 on R$150 procedure -> remaining R$100, concurrent payment test
  const slot2Start = new Date(slotStart.getTime() + 4 * 60 * 60 * 1000);
  const slot2End = new Date(slot2Start.getTime() + 120 * 60000);
  const partialApp = await api('/api/appointments', {
    method: 'POST',
    token: freshTokenA,
    body: {
      client_id: clientA.data.id,
      service_id: perolaService.id,
      appointment_type: 'APPLICATION',
      start_time: slot2Start.toISOString(),
      end_time: slot2End.toISOString(),
      duration_minutes: 120,
      total_amount_cents: 15000,
      deposit_amount_cents: 5000,
    },
  });
  assert.equal(partialApp.status, 201);
  assert.equal(partialApp.data.payment_status, 'DEPOSIT_PAID');
  assert.equal(partialApp.data.remaining_cents, 10000);

  // Overpayment (> 10000) must return 400
  const overpay = await api(`/api/appointments/${partialApp.data.id}/payments`, {
    method: 'POST',
    token: freshTokenA,
    body: { amount_cents: 12000 },
  });
  assert.equal(overpay.status, 400, 'Overpayment must be rejected with 400');

  // 20 simultaneous payments of R$100 with distinct keys -> 1 succeeds (201), 19 fail (400)
  const concurrentPays = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      api(`/api/appointments/${partialApp.data.id}/payments`, {
        method: 'POST',
        token: freshTokenA,
        body: { amount_cents: 10000, idempotency_key: `conc_pay_${ts}_${i}` },
      })
    )
  );
  const paySuccess = concurrentPays.filter((r) => r.status === 201);
  const payFails = concurrentPays.filter((r) => r.status === 400);
  assert.equal(paySuccess.length, 1, `Expected 1 payment accepted under 20x concurrency, got ${paySuccess.length}`);
  assert.equal(payFails.length, 19, `Expected 19 payments rejected with 400, got ${payFails.length}`);

  // Sequential idempotency replay using the winning key
  const winningEntryId = paySuccess[0].data.entry.id;
  const winningKey = paySuccess[0].data.entry.idempotency_key;
  assert.ok(winningKey, 'Idempotency key must be persisted in database column');
  const seqReplay = await api(`/api/appointments/${partialApp.data.id}/payments`, {
    method: 'POST',
    token: freshTokenA,
    body: { amount_cents: 10000, idempotency_key: winningKey },
  });
  assert.equal(seqReplay.status, 200, 'Sequential idempotent replay must return 200');
  assert.equal(seqReplay.data.entry.id, winningEntryId, 'Idempotent replay must return original entry');

  // Post-restart durable idempotency test: kill and wait for clean exit, then restart Express server process!
  const exitPromise = new Promise((resolve) => serverProc.once('exit', resolve));
  serverProc.kill('SIGTERM');
  await exitPromise;
  serverProc = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT, NODE_ENV: 'test', TZ: 'America/Sao_Paulo' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForHealth();

  const postRestartReplay = await api(`/api/appointments/${partialApp.data.id}/payments`, {
    method: 'POST',
    token: freshTokenA,
    body: { amount_cents: 10000, idempotency_key: winningKey },
  });
  assert.equal(postRestartReplay.status, 200, 'Post-restart idempotent replay must return 200');
  assert.equal(postRestartReplay.data.entry.id, winningEntryId, 'Post-restart replay must return exact persisted DB entry');

  // Refund test on partialApp
  const refundRes = await api(`/api/appointments/${partialApp.data.id}/refund`, {
    method: 'POST',
    token: freshTokenA,
    body: { reason: 'Teste de estorno Diamond' },
  });
  assert.equal(refundRes.status, 200);
  assert.equal(refundRes.data.appointment.payment_status, 'REFUNDED');

  // Negative financial entry rejected
  const negEntry = await api('/api/finance/entries', {
    method: 'POST',
    token: freshTokenA,
    body: { description: 'Neg', amount: -50 },
  });
  assert.equal(negEntry.status, 400, 'Negative financial entry must be rejected');

  // Verify /api/finance/overview, /api/finance/dre & /api/notifications return HTTP 200 with exact integer-cent math
  const testExpense = await api('/api/finance/expenses', {
    method: 'POST',
    token: freshTokenA,
    body: {
      description: `Despesa Teste Overview ${ts}`,
      amount_cents: 4500,
      status: 'PAID',
      recurrence: 'NONE',
    },
  });
  assert.equal(testExpense.status, 201, 'Expense creation must return 201');

  const pendingExpense = await api('/api/finance/expenses', {
    method: 'POST',
    token: freshTokenA,
    body: {
      description: `Despesa Pendente Vencida ${ts}`,
      amount_cents: 2500,
      status: 'PENDING',
      due_date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
  });
  assert.equal(pendingExpense.status, 201, 'Pending expense creation must return 201');

  const overviewRes = await api('/api/finance/overview', { token: freshTokenA });
  assert.equal(overviewRes.status, 200, '/api/finance/overview must return HTTP 200');
  assert.ok(overviewRes.data.kpis.total_revenue_cents >= 15000, 'Overview total_revenue_cents must include R$150');
  assert.ok(overviewRes.data.kpis.total_expenses_cents >= 4500, 'Overview total_expenses_cents must include paid expense');
  assert.ok(overviewRes.data.kpis.accounts_payable_cents >= 2500, 'Overview accounts_payable_cents must include pending expense');
  assert.equal(
    overviewRes.data.kpis.net_profit_cents,
    overviewRes.data.kpis.total_revenue_cents - overviewRes.data.kpis.total_expenses_cents,
    'Overview net_profit_cents must equal revenue - expenses'
  );

  const nowYear = new Date().getFullYear();
  const nowMonth = new Date().getMonth() + 1;
  const dreRes = await api(`/api/finance/dre?year=${nowYear}&month=${nowMonth}`, { token: freshTokenA });
  assert.equal(dreRes.status, 200, '/api/finance/dre must return HTTP 200');
  assert.equal(
    dreRes.data.dre.operating_income_cents,
    dreRes.data.dre.net_revenue_cents - dreRes.data.dre.variable_costs_cents - dreRes.data.dre.fixed_costs_cents,
    'DRE operating_income_cents must be mathematically exact'
  );

  const notifRes = await api('/api/notifications', { token: freshTokenA });
  assert.equal(notifRes.status, 200, '/api/notifications must return HTTP 200');
  assert.ok(
    notifRes.data.systemAlerts.some((a) => a.id === 'alert_overdue_expenses'),
    'Notifications must detect overdue PENDING expense by due_date < now'
  );

  await prisma.financialExpense.deleteMany({
    where: { id: { in: [testExpense.data.id, pendingExpense.data.id] } },
  });

  console.log('✅ 7. Financial Engine (20x Concurrent Payments, Post-Restart DB Idempotency, Overview, DRE, Notifications & Refund) passed');

  // 8. Inventory Negative Stock Guard
  const invItem = await api('/api/inventory/items', {
    method: 'POST',
    token: freshTokenA,
    body: { name: `Cola Teste ${ts}`, category: 'GLUE', quantity: 1, min_quantity: 1, cost_price: 90 },
  });
  assert.equal(invItem.status, 201);
  const negStock = await api('/api/inventory/movement', {
    method: 'POST',
    token: freshTokenA,
    body: { inventory_item_id: invItem.data.id, movement_type: 'OUT', quantity: 2 },
  });
  assert.equal(negStock.status, 400, 'Negative stock movement must be rejected with 400');
  console.log('✅ 8. Inventory Negative Stock Guard passed');

  // 9. Honest Integration Status & WhatsApp Casing Fix
  const gcal = await api('/api/integrations/google-calendar/status', { token: freshTokenA });
  assert.equal(gcal.status, 200);
  assert.equal(gcal.data.is_connected, false);
  assert.equal(gcal.data.sync_status, 'NOT_CONFIGURED');

  const wa = await api('/api/integrations/whatsapp/automations', { token: freshTokenA });
  assert.equal(wa.status, 200, 'WhatsApp automations route must work (whatsAppAutomation casing fixed)');
  assert.equal(wa.data.provider_configured, false);
  console.log('✅ 9. Honest Integration Status (Google Calendar & WhatsApp NOT_CONFIGURED) passed');

  // 10. Public Services & Available Slots (America/Sao_Paulo)
  const pubServices = await api('/api/public/services');
  assert.equal(pubServices.status, 200);
  assert.ok(pubServices.data.length >= 5, 'Official 5 lash services must be exposed');
  console.log('✅ 10. Public Booking Catalog verified');

  // Cleanup synthetic test records
  await prisma.organization.delete({ where: { id: orgB.id } });
  await prisma.appointment.deleteMany({ where: { client_id: clientA.data.id } });
  await prisma.financialEntry.deleteMany({ where: { client_id: clientA.data.id } });
  await prisma.client.delete({ where: { id: clientA.data.id } });
  await prisma.inventoryItem.delete({ where: { id: invItem.data.id } });
  await prisma.user.deleteMany({ where: { id: { in: [ownerA.id, recepA.id] } } });

  console.log('\n🎉 ALL 10 OPERATION DIAMOND INTEGRATION & SECURITY SUITES PASSED!');
}

runTests()
  .catch((err) => {
    console.error('❌ INTEGRATION SUITE FAILED:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (serverProc) serverProc.kill('SIGTERM');
    await prisma.$disconnect();
  });
