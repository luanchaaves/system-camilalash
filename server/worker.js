// ========================================================================
// BEAUTY STUDIO OS 2.0 — DEDICATED ASYNCHRONOUS WORKER PROCESS
// BullMQ + Redis Background Processing (No Duplication with API, No PII Logs)
// ========================================================================

import 'dotenv/config';
import http from 'http';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import prisma from './lib/prisma.js';

const WORKER_HEALTH_PORT = Number(process.env.WORKER_HEALTH_PORT || 8090);

function isWhatsAppConfigured() {
  return Boolean(
    (process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) ||
      (process.env.EVOLUTION_API_URL &&
        process.env.EVOLUTION_API_KEY &&
        !process.env.EVOLUTION_API_KEY.startsWith('your-'))
  );
}

let connection = null;
try {
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    connection = new IORedis(redisUrl, {
      maxRetriesPerRequest: null,
    });
  } else {
    connection = new IORedis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT || 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      maxRetriesPerRequest: null,
    });
  }

  connection.on('error', (err) => {
    console.warn('[WORKER] Redis connection notice:', err.message);
  });
} catch (e) {
  console.warn('[WORKER] Redis initialization failed:', e.message);
}

export const reminderQueue = connection ? new Queue('appointment-reminders', { connection }) : null;
export const whatsappQueue = connection ? new Queue('whatsapp-dispatch', { connection }) : null;

let reminderWorker = null;
let reconciliationTimer = null;

if (connection) {
  reminderWorker = new Worker(
    'appointment-reminders',
    async (job) => {
      const { appointmentId, type } = job.data || {};
      if (!appointmentId) return { status: 'skipped', reason: 'missing_appointment_id' };

      const app = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        select: { id: true, status: true, organization_id: true, start_time: true },
      });

      if (!app || app.status === 'CANCELLED' || app.status === 'NO_SHOW') {
        return { status: 'skipped', reason: 'appointment_inactive' };
      }

      if (!isWhatsAppConfigured()) {
        // Honesto: nunca declara mensagem enviada se nenhum provedor externo está configurado
        return { status: 'skipped_not_configured', type };
      }

      return { status: 'queued_for_provider', appointmentId: app.id, type };
    },
    { connection }
  );

  reminderWorker.on('failed', (job, err) => {
    console.error(`[WORKER] Job ${job?.id} failed:`, err.message);
  });
}

// Reconciliation loop rodando SOMENTE no processo do worker
async function runReconciliation() {
  try {
    const now = new Date();
    const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const count = await prisma.appointment.count({
      where: {
        status: { in: ['SCHEDULED', 'CONFIRMED'] },
        start_time: { gte: now, lte: in24Hours },
      },
    });

    if (count > 0) {
      console.log(`[RECONCILIATION] ${count} upcoming appointment(s) in next 24h (provider_configured=${isWhatsAppConfigured()}).`);
    }
  } catch (err) {
    console.error('[RECONCILIATION_ERROR]', err.message);
  }
}

reconciliationTimer = setInterval(runReconciliation, 10 * 60 * 1000);

// Healthcheck HTTP dedicado do Worker
const healthServer = http.createServer(async (req, res) => {
  if (req.url === '/health') {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const redisOk = connection ? (await connection.ping()) === 'PONG' : false;
      res.writeHead(redisOk ? 200 : 503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: redisOk ? 'healthy' : 'degraded', worker: true, redis: redisOk }));
    } catch {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'unhealthy', worker: true }));
    }
    return;
  }
  res.writeHead(404);
  res.end();
});

healthServer.listen(WORKER_HEALTH_PORT, '0.0.0.0', () => {
  console.log(`[WORKER] Dedicated BullMQ Worker active. Health probe on port ${WORKER_HEALTH_PORT}.`);
});

async function shutdown(signal) {
  console.log(`[WORKER_SHUTDOWN] Signal ${signal} received. Closing worker...`);
  if (reconciliationTimer) clearInterval(reconciliationTimer);
  healthServer.close();
  if (reminderWorker) await reminderWorker.close();
  if (reminderQueue) await reminderQueue.close();
  if (whatsappQueue) await whatsappQueue.close();
  if (connection) await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
