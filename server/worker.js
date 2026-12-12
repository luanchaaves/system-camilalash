// ========================================================================
// BEAUTY STUDIO OS 2.0 — ASYNCHRONOUS WORKER & QUEUE ENGINE
// BullMQ + Redis Background Processing (Reminders, Webhooks, Reconciliation)
// ========================================================================

import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import prisma from './lib/prisma.js';

let connection = null;

try {
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    connection = new IORedis(redisUrl, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
  } else {
    connection = new IORedis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT || 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      maxRetriesPerRequest: null,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
  }

  connection.on('error', (err) => {
    console.warn('[WORKER] Redis connection notice:', err.message);
  });
} catch (e) {
  console.warn('[WORKER] Redis connection skipped in standalone mode:', e.message);
}

export const reminderQueue = connection ? new Queue('appointment-reminders', { connection }) : null;
export const whatsappQueue = connection ? new Queue('whatsapp-dispatch', { connection }) : null;

// Worker Processor for Appointment Reminders
if (connection) {
  const reminderWorker = new Worker(
    'appointment-reminders',
    async (job) => {
      console.log(`[WORKER] Processing job ${job.id}:`, job.name, job.data);
      const { appointmentId, type } = job.data;

      const app = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: { client: true, service: true, organization: true },
      });

      if (!app || app.status === 'CANCELLED' || app.status === 'NO_SHOW') {
        return { status: 'skipped', reason: 'Appointment not active' };
      }

      console.log(`[WORKER] Triggered ${type} reminder for ${app.client.full_name} (${app.client.phone})`);
      return { status: 'dispatched', client: app.client.full_name, time: app.start_time };
    },
    { connection }
  );

  reminderWorker.on('completed', (job) => {
    console.log(`[WORKER] Job ${job.id} completed successfully.`);
  });

  reminderWorker.on('failed', (job, err) => {
    console.error(`[WORKER] Job ${job?.id} failed with error:`, err.message);
  });
}

// Scheduled Cron-like reconciliation loop (runs every 10 minutes in memory if BullMQ is idle)
export function startInternalReconciliationEngine() {
  console.log('⏰ Starting Beauty Studio OS Internal Reconciliation Engine...');

  setInterval(async () => {
    try {
      // 1. Check upcoming appointments in the next 24h needing reminder
      const now = new Date();
      const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const upcoming = await prisma.appointment.findMany({
        where: {
          status: 'SCHEDULED',
          start_time: { gte: now, lte: in24Hours },
        },
        include: { client: true, service: true },
      });

      if (upcoming.length > 0) {
        console.log(`[RECONCILIATION] ${upcoming.length} upcoming appointments in the next 24h.`);
      }
    } catch (err) {
      console.error('[RECONCILIATION_ERROR]', err.message);
    }
  }, 10 * 60 * 1000);
}

export default { reminderQueue, whatsappQueue, startInternalReconciliationEngine };
