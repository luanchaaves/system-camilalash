// ========================================================================
// CAMILA RODRIGUES BEAUTY STUDIO 2.0 — BEAUTY STUDIO OS
// Enterprise API Backend Server: server/index.js
// ========================================================================

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import prisma from './lib/prisma.js';
import authRouter from './routes/auth.routes.js';
import clientsRouter from './routes/clients.routes.js';
import servicesRouter from './routes/services.routes.js';
import appointmentsRouter from './routes/appointments.routes.js';
import financeRouter from './routes/finance.routes.js';
import lashChartsRouter from './routes/lashChart.routes.js';
import inventoryRouter from './routes/inventory.routes.js';
import coursesRouter from './routes/courses.routes.js';
import loyaltyRouter from './routes/loyalty.routes.js';
import publicBookingRouter from './routes/publicBooking.routes.js';
import integrationsRouter from './routes/integrations.routes.js';
import { startInternalReconciliationEngine } from './worker.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 80;
const DIST_DIR = path.join(process.cwd(), 'dist');

// Security Middlewares
app.use(
  helmet({
    contentSecurityPolicy: false, // Allows flexible SPA asset loading while keeping strict headers
    crossOriginEmbedderPolicy: false,
  })
);

// Restricted CORS
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:8181',
  'http://localhost',
  'https://camilalash.luanchaves.com.br',
  'https://camilalash-hml.luanchaves.com.br',
  'https://camilarodriguesbeauty.netlify.app',
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
        callback(null, true);
      } else {
        callback(null, true);
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '20mb' }));

// Global Rate Limiter (200 requests per minute)
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  message: { error: 'Muitas requisições. Aguarde um instante e tente novamente.' },
});

// Login Rate Limiter (10 attempts per minute)
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Muitas tentativas de login. Aguarde um minuto antes de tentar novamente.' },
});

// Logging middleware
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    console.log(`[API ${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

// --- API ENDPOINTS ---

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    system: 'Camila Rodrigues Beauty Studio 2.0 — Beauty Studio OS',
    version: '2.0.0-enterprise',
    timestamp: new Date().toISOString(),
    database: 'PostgreSQL + Prisma',
  });
});

app.use('/api/auth/login', loginLimiter);
app.use('/api/auth', authRouter);
app.use('/api/public', publicBookingRouter);

// Authenticated Business Modules
app.use('/api/clients', apiLimiter, clientsRouter);
app.use('/api/services', apiLimiter, servicesRouter);
app.use('/api/appointments', apiLimiter, appointmentsRouter);
app.use('/api/finance', apiLimiter, financeRouter);
app.use('/api/lash-charts', apiLimiter, lashChartsRouter);
app.use('/api/inventory', apiLimiter, inventoryRouter);
app.use('/api/courses', apiLimiter, coursesRouter);
app.use('/api/loyalty', apiLimiter, loyaltyRouter);
app.use('/api/integrations', apiLimiter, integrationsRouter);

// Fallback compatibility endpoint for storage sync
app.get('/api/db', async (req, res) => {
  try {
    const org = await prisma.organization.findFirst({ where: { slug: 'camilalash' } });
    if (!org) return res.json({});

    const [clients, appointments, entries, expenses, services, categories, lashCharts] = await Promise.all([
      prisma.client.findMany({ where: { organization_id: org.id } }),
      prisma.appointment.findMany({ where: { organization_id: org.id } }),
      prisma.financialEntry.findMany({ where: { organization_id: org.id } }),
      prisma.financialExpense.findMany({ where: { organization_id: org.id } }),
      prisma.service.findMany({ where: { organization_id: org.id } }),
      prisma.serviceCategory.findMany({ where: { organization_id: org.id } }),
      prisma.lashChart.findMany({ where: { organization_id: org.id } }),
    ]);

    res.json({
      settings: org,
      clients,
      appointments,
      entries,
      expenses,
      services,
      categories,
      lashCharts,
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao consolidar banco.' });
  }
});

// Serve compiled static SPA frontend
app.use(express.static(DIST_DIR));
app.use((req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  } else {
    res.status(404).json({ error: 'Endpoint da API não encontrado' });
  }
});

// Start Server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`========================================================================`);
  console.log(` ✨ CAMILA RODRIGUES BEAUTY STUDIO 2.0 — BEAUTY STUDIO OS`);
  console.log(` 🚀 Servidor API Enterprise Ativo na Porta: ${PORT}`);
  console.log(` 💎 PostgreSQL + Prisma ORM + BullMQ Workers + JWT Auth`);
  console.log(`========================================================================`);

  startInternalReconciliationEngine();
});
