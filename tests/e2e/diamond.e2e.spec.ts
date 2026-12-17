import { test, expect, Page } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'laptop-1366', width: 1366, height: 768 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'mobile-390', width: 390, height: 844 },
];

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

async function loginAsAdmin(page: Page) {
  await page.goto('/login', { waitUntil: 'load' });
  await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
  await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /Entrar no Sistema/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
}

function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const serverErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const firstLine = msg.text().split('\n')[0].slice(0, 240);
      consoleErrors.push(firstLine);
    }
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(`pageerror: ${err.message.slice(0, 240)}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
  });
  return { consoleErrors, serverErrors };
}

test.describe('Operation Diamond — Public & Unauthenticated Guards', () => {
  test('Unauthenticated root redirects to /login with empty inputs and zero /api/db 404 errors', async ({ page }) => {
    const { consoleErrors } = attachErrorCollectors(page);
    const failedApiDb: string[] = [];
    page.on('response', (res) => {
      if (res.url().includes('/api/db')) failedApiDb.push(res.url());
    });

    await page.goto('/', { waitUntil: 'load' });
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
      await page.goto('/login', { waitUntil: 'load' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow).toBe(false);
    });
  }
});

test.describe('Operation Diamond — Independent Authenticated Journeys', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'Set E2E_ADMIN_EMAIL & E2E_ADMIN_PASSWORD to run authenticated E2E');

  test('1. Auth session persistence across reload, Dashboard & Logout protection', async ({ page }) => {
    const { consoleErrors, serverErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1366, height: 768 });

    await loginAsAdmin(page);
    await expect(page.getByRole('complementary').getByRole('link', { name: 'Agenda & Atendimentos' })).toBeVisible();

    await page.reload({ waitUntil: 'load' });
    await expect(page).not.toHaveURL(/\/login/);

    // Logout via User Profile Menu
    await page.locator('header').getByRole('button').last().click();
    await page.getByRole('button', { name: /Encerrar Sessão/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/agenda', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/login/);

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('2. Clientes CRUD & Servicos official catalog persistence', async ({ page }) => {
    const { consoleErrors, serverErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await loginAsAdmin(page);

    // Verify 5 official procedures
    await page.goto('/servicos', { waitUntil: 'load' });
    for (const srv of ['Volume Cristal', 'Volume Esmeralda', 'Volume Jade', 'Volume Rubi', 'Volume Pérola VIP']) {
      await expect(page.getByRole('heading', { name: srv })).toBeVisible();
    }

    // Create deterministic client & verify persistence after reload
    const uid = `${Date.now()}${Math.floor(Math.random() * 100)}`.slice(-6);
    const clientName = `Cliente E2E ${uid}`;
    const clientPhone = `11991${uid}`;

    await page.goto('/clientes', { waitUntil: 'load' });
    await page.getByRole('button', { name: /Nova Cliente/i }).click();
    await page.getByPlaceholder('Ex: Mariana Silva Santos').fill(clientName);
    await page.getByPlaceholder('11987654321').fill(clientPhone);
    await page.getByRole('button', { name: /Cadastrar Cliente/i }).click();
    await expect(page.getByText(clientName)).toBeVisible({ timeout: 10000 });

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByText(clientName)).toBeVisible({ timeout: 10000 });

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('3. Agenda Operational Center: Views, Booking, Detail Drawer, Status & Payment persistence', async ({ page }) => {
    const { consoleErrors, serverErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await loginAsAdmin(page);

    // Create isolated client for this scenario
    const uid = `${Date.now()}${Math.floor(Math.random() * 100)}`.slice(-6);
    const clientName = `Agenda Client ${uid}`;
    const clientPhone = `11992${uid}`;

    await page.goto('/clientes', { waitUntil: 'load' });
    await page.getByRole('button', { name: /Nova Cliente/i }).click();
    await page.getByPlaceholder('Ex: Mariana Silva Santos').fill(clientName);
    await page.getByPlaceholder('11987654321').fill(clientPhone);
    await page.getByRole('button', { name: /Cadastrar Cliente/i }).click();
    await expect(page.getByText(clientName)).toBeVisible({ timeout: 10000 });

    // Agenda views & booking
    await page.goto('/agenda', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: /Central de Agenda/i })).toBeVisible();
    await page.getByRole('button', { name: 'Timeline Dia' }).click();
    await page.getByRole('button', { name: 'Mês' }).click();
    await page.getByRole('button', { name: 'Semana' }).click();

    await page.getByRole('button', { name: /Novo Agendamento/i }).click();
    const bookingModal = page.getByRole('dialog');
    await bookingModal.locator('select').first().selectOption({ label: `${clientName} (${clientPhone})` });
    await bookingModal.locator('input[type="time"]').fill('11:00');
    await bookingModal.getByRole('button', { name: /Confirmar Agendamento/i }).click();

    const appointmentCard = page.getByRole('button', { name: new RegExp(clientName) });
    await expect(appointmentCard).toBeVisible({ timeout: 10000 });

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByRole('button', { name: new RegExp(clientName) })).toBeVisible({ timeout: 10000 });

    // Open Detail Drawer -> Confirm -> Complete -> Record Payment
    await page.getByRole('button', { name: new RegExp(clientName) }).click();
    const drawer = page.getByRole('dialog');
    await drawer.getByRole('button', { name: /^Confirmar$/i }).click();
    await drawer.getByRole('button', { name: /Concluir/i }).click();
    await drawer.getByRole('button', { name: /Confirmar Pagamento/i }).click();
    await expect(drawer.getByText('Quitado')).toBeVisible({ timeout: 10000 });

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('4. Estoque & Prontuario (Lash Chart) CRUD + Details Modal persistence', async ({ page }) => {
    const { consoleErrors, serverErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await loginAsAdmin(page);

    const uid = `${Date.now()}${Math.floor(Math.random() * 100)}`.slice(-6);
    const clientName = `Lash Client ${uid}`;
    const clientPhone = `11993${uid}`;

    await page.goto('/clientes', { waitUntil: 'load' });
    await page.getByRole('button', { name: /Nova Cliente/i }).click();
    await page.getByPlaceholder('Ex: Mariana Silva Santos').fill(clientName);
    await page.getByPlaceholder('11987654321').fill(clientPhone);
    await page.getByRole('button', { name: /Cadastrar Cliente/i }).click();
    await expect(page.getByText(clientName)).toBeVisible({ timeout: 10000 });

    // Estoque
    const itemName = `Cola Diamond ${uid}`;
    await page.goto('/estoque', { waitUntil: 'load' });
    await page.getByRole('button', { name: /Novo Insumo/i }).click();
    await page.getByPlaceholder(/Ex: Fios Nagaraku/i).fill(itemName);
    await page.getByRole('button', { name: /Salvar Insumo/i }).click();
    await expect(page.getByText(itemName)).toBeVisible({ timeout: 10000 });
    await page.reload({ waitUntil: 'load' });
    await expect(page.getByText(itemName)).toBeVisible({ timeout: 10000 });

    // Prontuario
    await page.goto('/prontuario', { waitUntil: 'load' });
    await page.getByRole('button', { name: /Nova Ficha Técnica/i }).click();
    await page.locator('select').first().selectOption({ label: `${clientName} (${clientPhone})` });
    await page.getByRole('button', { name: /Salvar Ficha/i }).click();
    await expect(page.getByText(clientName)).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Ver Detalhes/i }).first().click();
    await expect(page.getByRole('heading', { name: /Ficha Técnica —/i })).toBeVisible();
    await page.getByRole('button', { name: 'Fechar' }).click();

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('5. Financeiro, Precificacao, Fidelidade, Cursos, Relatorios, Configuracoes & Public Portal', async ({ page }) => {
    const { consoleErrors, serverErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await loginAsAdmin(page);

    for (const route of ['/financeiro', '/precificacao', '/fidelidade', '/cursos', '/relatorios', '/configuracoes']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(overflow, `Overflow detected on ${route}`).toBe(false);
      expect(consoleErrors, `Console errors on ${route}: ${consoleErrors.join(' | ')}`).toEqual([]);
    }

    // Honest NOT_CONFIGURED state for Google Calendar
    await page.getByRole('button', { name: /Google/i }).click();
    await expect(page.getByText(/NÃO CONFIGURADO/i).first()).toBeVisible();

    // Public Booking Portal
    await page.goto('/agendar', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Escolha seu Procedimento' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Volume Cristal' })).toBeVisible();

    expect(serverErrors, `Server errors: ${serverErrors.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
  });

  test('6. Authenticated Responsiveness (5 viewports) & Desktop/Mobile Menu Accessibility', async ({ page }) => {
    const { consoleErrors, serverErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await loginAsAdmin(page);

    // Desktop sidebar accessibility
    await page.goto('/agenda', { waitUntil: 'load' });
    await expect(page.getByRole('complementary').getByRole('link', { name: 'Engenharia de Preços' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Novo Agendamento/i })).toBeVisible({ timeout: 10000 });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(overflow, `Agenda overflow on ${vp.name}`).toBe(false);
    }

    // Mobile drawer accessibility (scoped strictly to dialog — zero strict mode collision)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /Abrir menu de módulos/i }).click();
    const mobileDrawer = page.getByRole('dialog');
    await expect(mobileDrawer).toBeVisible();
    await expect(mobileDrawer.getByRole('link', { name: 'Engenharia de Preços' })).toBeVisible();
    await expect(mobileDrawer.getByRole('link', { name: 'Lash Academy & Cursos' })).toBeVisible();
    await mobileDrawer.getByRole('button', { name: /Fechar menu/i }).click();
    await expect(mobileDrawer).toBeHidden();

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
