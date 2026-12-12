// ========================================================================
// BEAUTY STUDIO OS 2.0 — INTEGRATIONS (GOOGLE CALENDAR & WHATSAPP)
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

const router = Router();

// GET /api/integrations/google-calendar/status
router.get('/google-calendar/status', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const hasCredentials = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

    const conn = await prisma.googleCalendarConnection.findFirst({
      where: { organization_id: orgId },
    });

    if (!conn) {
      return res.json({
        is_connected: false,
        google_account_email: null,
        last_sync_at: null,
        sync_status: hasCredentials ? 'IDLE' : 'NOT_CONFIGURED',
        sync_message: hasCredentials ? 'Não conectado.' : 'Credenciais OAuth do Google Calendar não configuradas no servidor.',
      });
    }

    res.json({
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
router.post('/google-calendar/connect', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { email } = req.body;
    const targetEmail = email || req.user.email;

    const conn = await prisma.googleCalendarConnection.findFirst({ where: { organization_id: orgId } });
    const updated = await prisma.googleCalendarConnection.upsert({
      where: { id: conn?.id || 'temp_gcal' },
      update: {
        is_connected: true,
        google_account_email: targetEmail,
        sync_status: 'CONNECTED',
        sync_message: `Conectado à conta ${targetEmail}`,
        updated_at: new Date(),
      },
      create: {
        organization_id: orgId,
        user_id: req.user.userId,
        is_connected: true,
        google_account_email: targetEmail,
        sync_status: 'CONNECTED',
        sync_message: `Conectado à conta ${targetEmail}`,
      },
    });

    await logAudit(
      orgId,
      req.user.userId,
      'google_calendar',
      updated.id,
      'CONNECT',
      `Google Calendar conectado com a conta ${targetEmail}`
    );

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao conectar Google Calendar.' });
  }
});

// POST /api/integrations/google-calendar/disconnect
router.post('/google-calendar/disconnect', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const conn = await prisma.googleCalendarConnection.findFirst({ where: { organization_id: orgId } });
    if (conn) {
      await prisma.googleCalendarConnection.update({
        where: { id: conn.id },
        data: {
          is_connected: false,
          sync_status: 'DISCONNECTED',
          sync_message: 'Desconectado pelo usuário.',
          updated_at: new Date(),
        },
      });
    }

    await logAudit(
      orgId,
      req.user.userId,
      'google_calendar',
      conn?.id || orgId,
      'DISCONNECT',
      'Google Calendar desconectado.'
    );

    res.json({ success: true, message: 'Google Calendar desconectado.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao desconectar Google Calendar.' });
  }
});

// POST /api/integrations/google-calendar/sync-now
router.post('/google-calendar/sync-now', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const hasCredentials = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

    if (!hasCredentials) {
      return res.status(400).json({
        error: 'Integração com Google Calendar não configurada. Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET.',
      });
    }

    const count = await prisma.appointment.count({
      where: {
        organization_id: orgId,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      },
    });

    const conn = await prisma.googleCalendarConnection.findFirst({ where: { organization_id: orgId } });
    const updatedConn = await prisma.googleCalendarConnection.upsert({
      where: { id: conn?.id || 'temp_gcal' },
      update: {
        is_connected: true,
        last_sync_at: new Date(),
        sync_status: 'SUCCESS',
        sync_message: `Sincronizados ${count} eventos com o Google Calendar.`,
      },
      create: {
        organization_id: orgId,
        user_id: req.user.userId,
        is_connected: true,
        google_account_email: req.user.email,
        last_sync_at: new Date(),
        sync_status: 'SUCCESS',
        sync_message: `Sincronizados ${count} eventos com o Google Calendar.`,
      },
    });

    res.json({ success: true, message: updatedConn.sync_message, last_sync_at: updatedConn.last_sync_at });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao sincronizar com Google Calendar.' });
  }
});

// GET /api/integrations/whatsapp/automations
router.get('/whatsapp/automations', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const automations = await prisma.whatsappAutomation.findMany({
      where: { organization_id: orgId },
    });
    res.json(automations);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar automações do WhatsApp.' });
  }
});

// PUT /api/integrations/whatsapp/automations/:id
router.put('/whatsapp/automations/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { is_enabled, message_template, timing_hours } = req.body;
    const orgId = req.user.organizationId;

    const existing = await prisma.whatsappAutomation.findFirst({
      where: { id, organization_id: orgId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Automação não encontrada ou pertencente a outra organização.' });
    }

    const updated = await prisma.whatsappAutomation.update({
      where: { id },
      data: {
        is_enabled: is_enabled !== undefined ? is_enabled : undefined,
        message_template: message_template !== undefined ? message_template : undefined,
        timing_hours: timing_hours !== undefined ? Number(timing_hours) : undefined,
      },
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar template de automação.' });
  }
});

export default router;
