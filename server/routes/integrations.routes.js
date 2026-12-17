// ========================================================================
// BEAUTY STUDIO OS 2.0 — INTEGRATIONS (GOOGLE CALENDAR & WHATSAPP)
// Honest Status Reporting — Zero Simulated Connections or Fake Syncs
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();

function isGoogleOAuthConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      !process.env.GOOGLE_CLIENT_ID.startsWith('your-') &&
      !process.env.GOOGLE_CLIENT_SECRET.startsWith('your-')
  );
}

function isWhatsAppProviderConfigured() {
  const hasMeta = Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  const hasEvo = Boolean(
    process.env.EVOLUTION_API_URL &&
      process.env.EVOLUTION_API_KEY &&
      !process.env.EVOLUTION_API_KEY.startsWith('your-')
  );
  return hasMeta || hasEvo;
}

// GET /api/integrations/google-calendar/status
router.get('/google-calendar/status', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const configured = isGoogleOAuthConfigured();

    if (!configured) {
      return res.json({
        configured: false,
        is_connected: false,
        google_account_email: null,
        last_sync_at: null,
        sync_status: 'NOT_CONFIGURED',
        sync_message:
          'NÃO CONFIGURADO: Defina GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e GOOGLE_REDIRECT_URI no servidor para habilitar o OAuth 2.0 real do Google Calendar.',
      });
    }

    const conn = await prisma.googleCalendarConnection.findFirst({
      where: { organization_id: orgId },
    });

    if (!conn || !conn.refresh_token_encrypted) {
      return res.json({
        configured: true,
        is_connected: false,
        google_account_email: null,
        last_sync_at: null,
        sync_status: 'IDLE',
        sync_message: 'Credenciais configuradas. Aguardando autorização OAuth 2.0 da conta Google.',
      });
    }

    res.json({
      configured: true,
      is_connected: conn.is_connected,
      google_account_email: conn.google_account_email || null,
      last_sync_at: conn.last_sync_at || null,
      sync_status: conn.sync_status || 'IDLE',
      sync_message: conn.sync_message || 'Pronto para sincronização.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao consultar status do Google Calendar.' });
  }
});

// POST /api/integrations/google-calendar/connect
router.post('/google-calendar/connect', authenticate, authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    if (!isGoogleOAuthConfigured()) {
      return res.status(503).json({
        error:
          'Integração Google Calendar NÃO CONFIGURADA. É necessário configurar GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e GOOGLE_REDIRECT_URI para iniciar o fluxo OAuth 2.0 real.',
        status: 'NOT_CONFIGURED',
      });
    }

    const redirectUri = process.env.GOOGLE_REDIRECT_URI || '';
    if (!redirectUri) {
      return res.status(503).json({
        error: 'GOOGLE_REDIRECT_URI não definido no ambiente para concluir o fluxo OAuth 2.0.',
        status: 'NOT_CONFIGURED',
      });
    }

    const scope = encodeURIComponent('https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email');
    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(process.env.GOOGLE_CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code&access_type=offline&prompt=consent&scope=${scope}`;

    res.json({
      configured: true,
      is_connected: false,
      auth_url: authUrl,
      sync_status: 'PENDING_OAUTH',
      sync_message: 'Redirecione para a URL de consentimento OAuth 2.0 do Google.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao iniciar conexão OAuth do Google Calendar.' });
  }
});

// POST /api/integrations/google-calendar/disconnect
router.post('/google-calendar/disconnect', authenticate, authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const conn = await prisma.googleCalendarConnection.findFirst({ where: { organization_id: orgId } });
    if (conn) {
      await prisma.googleCalendarConnection.update({
        where: { id: conn.id },
        data: {
          is_connected: false,
          access_token_encrypted: null,
          refresh_token_encrypted: null,
          sync_status: 'DISCONNECTED',
          sync_message: 'Desconectado pelo administrador.',
          updated_at: new Date(),
        },
      });
    }

    await logAudit(
      orgId,
      req.user.userId,
      req.user.fullName,
      'google_calendar',
      conn?.id || orgId,
      'UPDATE',
      { is_connected: conn?.is_connected ?? false },
      { is_connected: false, sync_status: 'DISCONNECTED' },
      req
    );

    res.json({
      success: true,
      is_connected: false,
      sync_status: isGoogleOAuthConfigured() ? 'DISCONNECTED' : 'NOT_CONFIGURED',
      message: 'Google Calendar desconectado.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao desconectar Google Calendar.' });
  }
});

// POST /api/integrations/google-calendar/sync-now
router.post('/google-calendar/sync-now', authenticate, authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    if (!isGoogleOAuthConfigured()) {
      return res.status(503).json({
        error: 'Google Calendar NÃO CONFIGURADO. Nenhuma sincronização foi executada.',
        status: 'NOT_CONFIGURED',
      });
    }

    const conn = await prisma.googleCalendarConnection.findFirst({ where: { organization_id: orgId } });
    if (!conn || !conn.is_connected || !conn.refresh_token_encrypted) {
      return res.status(400).json({
        error: 'Conta Google não autenticada via OAuth 2.0. Conecte sua conta antes de sincronizar.',
        status: 'NOT_CONNECTED',
      });
    }

    // Sem simulação: retorna status real até que o callback OAuth troque e armazene tokens válidos
    return res.status(501).json({
      error: 'Sincronização incremental com a API Google Calendar aguarda conclusão do fluxo OAuth 2.0 com tokens válidos.',
      status: 'NOT_CONFIGURED',
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao sincronizar com Google Calendar.' });
  }
});

// GET /api/integrations/whatsapp/status
router.get('/whatsapp/status', authenticate, async (req, res) => {
  const configured = isWhatsAppProviderConfigured();
  res.json({
    configured,
    status: configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
    provider: process.env.WHATSAPP_API_TOKEN ? 'META_CLOUD_API' : process.env.EVOLUTION_API_KEY && !process.env.EVOLUTION_API_KEY.startsWith('your-') ? 'EVOLUTION_API' : 'NONE',
    message: configured
      ? 'Provedor WhatsApp configurado.'
      : 'NÃO CONFIGURADO: Nenhum provedor oficial de WhatsApp está ativo. Mensagens automáticas não estão sendo disparadas.',
  });
});

// GET /api/integrations/whatsapp/automations
router.get('/whatsapp/automations', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const automations = await prisma.whatsAppAutomation.findMany({
      where: { organization_id: orgId },
      orderBy: { created_at: 'asc' },
    });
    res.json({
      provider_configured: isWhatsAppProviderConfigured(),
      automations,
    });
  } catch (err) {
    console.error('[WHATSAPP_AUTOMATIONS_GET_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao carregar automações do WhatsApp.' });
  }
});

// PUT /api/integrations/whatsapp/automations/:id
router.put('/whatsapp/automations/:id', authenticate, authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const { is_enabled, message_template, timing_hours } = req.body || {};
    const orgId = req.user.organizationId;

    const existing = await prisma.whatsAppAutomation.findFirst({
      where: { id, organization_id: orgId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Automação não encontrada nesta organização.' });
    }

    const updated = await prisma.whatsAppAutomation.update({
      where: { id },
      data: {
        is_enabled: is_enabled !== undefined ? Boolean(is_enabled) : undefined,
        message_template: message_template !== undefined ? String(message_template) : undefined,
        timing_hours: timing_hours !== undefined ? Number(timing_hours) : undefined,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'whatsapp_automation', id, 'UPDATE', {
      is_enabled: existing.is_enabled,
    }, { is_enabled: updated.is_enabled }, req);

    res.json(updated);
  } catch (err) {
    console.error('[WHATSAPP_AUTOMATIONS_UPDATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao atualizar template de automação.' });
  }
});

export default router;
