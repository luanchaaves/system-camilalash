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
import settingsRouter from './routes/settings.routes.js';
import { startInternalReconciliationEngine } from './worker.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 80;
const DIST_DIR = path.join(process.cwd(), 'dist');

// Configuração segura para Reverse Proxy (Cloudflare / Nginx)
app.set('trust proxy', 1);

// Security Middlewares
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

// Restricted Strict CORS Allowlist
const rawAllowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
  : [
      'https://camilalash.luanchaves.com.br',
      'https://camilalash-hml.luanchaves.com.br',
      'https://camilarodriguesbeauty.netlify.app',
      'http://localhost:5173',
      'http://localhost:8181',
      'http://localhost:80',
    ];

app.use(
  cors({
    origin: (origin, callback) => {
      // Permite requisições sem origin (mobile apps, curl, server-to-server) ou dentro da allowlist
      if (!origin || rawAllowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
        callback(null, true);
      } else {
        callback(new Error('Origem não permitida pelo CORS'));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '20mb' }));

// Global Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  message: { error: 'Muitas requisições. Aguarde um instante e tente novamente.' },
});

// Login & Auth Rate Limiter
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Muitas tentativas de login. Aguarde um minuto antes de tentar novamente.' },
});

// Healthcheck & Readiness Probe
const healthHandler = async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'healthy',
      system: 'Camila Rodrigues Beauty Studio 2.0 — Beauty Studio OS',
      version: '2.0.0-enterprise',
      database: 'connected (PostgreSQL)',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'unhealthy',
      database: 'disconnected',
      error: err.message,
    });
  }
};

app.get('/api/health', healthHandler);
app.get('/health', healthHandler);

// API Endpoints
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
app.use('/api/settings', apiLimiter, settingsRouter);

// Servir frontend SPA estático compilado pelo Vite
app.use(express.static(DIST_DIR));

// Fallback SPA para roteamento React Router
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Endpoint da API não encontrado.' });
  }
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

// Inicialização do servidor
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`================================================================`);
  console.log(`👑 CAMILA RODRIGUES BEAUTY STUDIO 2.0 — BEAUTY STUDIO OS`);
  console.log(`🚀 Servidor ativo na porta ${PORT} (NODE_ENV: ${process.env.NODE_ENV || 'development'})`);
  console.log(`📡 PostgreSQL & Prisma ORM Conectados`);
  console.log(`🔒 Endpoints Administrativos Seguros & Protegidos com RBAC`);
  console.log(`================================================================`);

  // Inicializa o motor de conciliação assíncrono interno
  startInternalReconciliationEngine();
});

// Graceful Shutdown
const shutdown = async (signal) => {
  console.log(`[SHUTDOWN] Sinal ${signal} recebido. Encerrando conexões de forma segura...`);
  server.close(async () => {
    await prisma.$disconnect();
    console.log('[SHUTDOWN] Servidor e conexões de banco finalizadas.');
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
