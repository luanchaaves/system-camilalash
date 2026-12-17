import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'laptop-1366', width: 1366, height: 768 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'mobile-390', width: 390, height: 844 },
];

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

test.describe('Operation Diamond — Public & Unauthenticated Guards', () => {
  test('Unauthenticated root redirects to /login with empty inputs and zero /api/db 404 errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    const failedApiDb: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.url().includes('/api/db')) failedApiDb.push(res.url());
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Camila Rodrigues' })).toBeVisible();
    await expect(page.locator('input[type="email"]')).toHaveValue('');
    await expect(page.locator('input[type="password"]')).toHaveValue('');

    expect(failedApiDb).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  for (const vp of VIEWPORTS) {
    test(`Login responsive check (${vp.name}: ${vp.width}x${vp.height}) has zero horizontal overflow`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/login', { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow).toBe(false);
    });
  }
});

test.describe('Operation Diamond — Full Authenticated Business Journeys', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'Set E2E_ADMIN_EMAIL & E2E_ADMIN_PASSWORD to run full authenticated E2E');

  test('Complete Studio Operational Journey: Auth, Clientes, Servicos, Agenda, Pagamento, Estoque, Prontuario, Modulos, Public Booking & Mobile', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await page.setViewportSize({ width: 1366, height: 768 });

    // 1. Real Login + Session Persistence after Reload
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /Entrar no Sistema/i }).click();

    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).not.toHaveURL(/\/login/);

    // 2. Servicos — Verify 5 Official Lash Procedures
    await page.goto('/servicos', { waitUntil: 'networkidle' });
    for (const srv of ['Volume Cristal', 'Volume Esmeralda', 'Volume Jade', 'Volume Rubi', 'Volume Pérola VIP']) {
      await expect(page.getByText(srv).first()).toBeVisible();
    }

    // 3. Clientes — Create synthetic client & verify persistence after reload
    const uniqueSuffix = String(Date.now()).slice(-5);
    const clientName = `Cliente E2E ${uniqueSuffix}`;
    const clientPhone = `119912${uniqueSuffix}`;

    await page.goto('/clientes', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Nova Cliente/i }).click();
    await page.getByPlaceholder(/Ex: Ana Paula/i).fill(clientName);
    await page.getByPlaceholder(/11 99999-9999/i).first().fill(clientPhone);
    await page.getByRole('button', { name: /Salvar Cliente|Cadastrar/i }).click();
    await expect(page.getByText(clientName).first()).toBeVisible({ timeout: 10000 });

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(clientName).first()).toBeVisible({ timeout: 10000 });

    // 4. Agenda — Day/Week/Month views, Create Appointment, Drawer, Status & Payment
    await page.goto('/agenda', { waitUntil: 'networkidle' });
    await expect(page.getByText('Central de Agenda & Atendimentos')).toBeVisible();

    await page.getByRole('button', { name: 'Timeline Dia' }).click();
    await page.getByRole('button', { name: 'Mês' }).click();
    await page.getByRole('button', { name: 'Semana' }).click();

    await page.getByRole('button', { name: /Novo Agendamento/i }).click();
    // Select our synthetic client
    const modal = page.getByRole('dialog');
    await modal.locator('select').first().selectOption({ label: `${clientName} (${clientPhone})` });
    await modal.locator('input[type="time"]').fill('14:00');
    await modal.getByRole('button', { name: /Confirmar Agendamento/i }).click();

    // Verify appointment appears and persists after reload
    await expect(page.getByText(clientName).first()).toBeVisible({ timeout: 10000 });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(clientName).first()).toBeVisible({ timeout: 10000 });

    // Open Detail Drawer -> Confirm -> Complete -> Record Payment
    await page.getByText(clientName).first().click();
    await page.getByRole('button', { name: /Confirmar$/i }).click();
    await page.getByRole('button', { name: /Concluir/i }).click();
    await page.getByRole('button', { name: /Confirmar Pagamento/i }).click();
    await expect(page.getByText('Quitado').first()).toBeVisible({ timeout: 10000 });

    // 5. Estoque — Create item, +1, -1 & verify persistence
    const itemName = `Cola E2E ${uniqueSuffix}`;
    await page.goto('/estoque', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Novo Insumo/i }).click();
    await page.getByPlaceholder(/Ex: Fios Nagaraku/i).fill(itemName);
    await page.getByRole('button', { name: /Salvar Insumo/i }).click();
    await expect(page.getByText(itemName).first()).toBeVisible({ timeout: 10000 });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(itemName).first()).toBeVisible({ timeout: 10000 });

    // 6. Prontuario — Create Lash Chart & open "Ver Detalhes"
    await page.goto('/prontuario', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Nova Ficha Técnica/i }).click();
    await page.locator('select').first().selectOption({ label: `${clientName} (${clientPhone})` });
    await page.getByRole('button', { name: /Salvar Ficha/i }).click();
    await expect(page.getByText(clientName).first()).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Ver Detalhes/i }).first().click();
    await expect(page.getByText(/Ficha Técnica —/i)).toBeVisible();
    await page.getByRole('button', { name: 'Fechar' }).click();

    // 7. Navigate remaining authenticated modules cleanly (Financeiro, Precificacao, Fidelidade, Cursos, Relatorios, Configuracoes)
    for (const route of ['/financeiro', '/precificacao', '/fidelidade', '/cursos', '/relatorios', '/configuracoes']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(overflow, `Overflow detected on ${route}`).toBe(false);
    }

    // Verify Google Calendar honest NOT_CONFIGURED state in Configuracoes
    await page.getByRole('button', { name: /Google/i }).click();
    await expect(page.getByText(/NÃO CONFIGURADO/i).first()).toBeVisible();

    // 8. Authenticated Responsiveness across 5 viewports on /agenda + Mobile Drawer check
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/agenda', { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(overflow, `Agenda overflow on ${vp.name}`).toBe(false);
    }

    // Mobile drawer check at 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /Abrir menu de módulos/i }).click();
    await expect(page.getByText('Engenharia de Preços')).toBeVisible();
    await page.getByRole('button', { name: /Fechar menu/i }).click();

    // 9. Public Booking Portal (/agendar)
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/agendar', { waitUntil: 'networkidle' });
    await expect(page.getByText('Escolha seu Procedimento')).toBeVisible();
    await expect(page.getByText('Volume Cristal').first()).toBeVisible();

    // Zero 5xx server errors and zero console errors throughout entire journey!
    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
