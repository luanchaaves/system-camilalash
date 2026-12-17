// ========================================================================
// CAMILA RODRIGUES BEAUTY STUDIO 2.0 — BEAUTY STUDIO OS
// Enterprise API Backend Server: server/index.js
// ========================================================================

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';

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
import notificationsRouter from './routes/notifications.routes.js';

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
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : [
      'https://camilalash.luanchaves.com.br',
      'http://localhost:5173',
      'http://localhost:8181',
      'http://localhost:80',
    ];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || rawAllowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);

// Limite de payload reduzido e seguro
app.use('/api/public', express.json({ limit: '1mb' }));
app.use(express.json({ limit: '5mb' }));

// Global API Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições. Aguarde um instante e tente novamente.' },
});

// Strict Auth & Password Reset Rate Limiter
const authStrictLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas de autenticação. Aguarde um minuto antes de tentar novamente.' },
});

// Public Portal Rate Limiter (Anti-Spam / Abuse)
const publicPortalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições no portal de agendamento. Tente novamente em instantes.' },
});

// Healthcheck & Readiness Probe (sem vazamento de erros internos ou caminhos)
const healthHandler = async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'healthy',
      system: 'Camila Rodrigues Beauty Studio 2.0 — Beauty Studio OS',
      version: '2.1.0-diamond',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: 'unhealthy',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
};

app.get('/api/health', healthHandler);
app.get('/health', healthHandler);

// Auth & Public Endpoints
app.use('/api/auth/login', authStrictLimiter);
app.use('/api/auth/refresh', authStrictLimiter);
app.use('/api/auth/forgot-password', authStrictLimiter);
app.use('/api/auth/reset-password', authStrictLimiter);
app.use('/api/auth', authRouter);
app.use('/api/public', publicPortalLimiter, publicBookingRouter);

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
app.use('/api/notifications', apiLimiter, notificationsRouter);

// Servir frontend SPA estático compilado pelo Vite
app.use(express.static(DIST_DIR));

// Fallback SPA para roteamento React Router
app.use((req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Endpoint da API não encontrado.' });
  }
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

// Inicialização do servidor (Worker roda exclusivamente em processo dedicado server/worker.js)
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`================================================================`);
  console.log(`CAMILA RODRIGUES BEAUTY STUDIO 2.0 — BEAUTY STUDIO OS`);
  console.log(`Servidor API ativo na porta ${PORT} (NODE_ENV: ${process.env.NODE_ENV || 'development'})`);
  console.log(`PostgreSQL & Prisma ORM Conectados | RBAC & Multi-Tenant Ativos`);
  console.log(`================================================================`);
});

// Graceful Shutdown
const shutdown = async (signal) => {
  console.log(`[SHUTDOWN] Sinal ${signal} recebido. Encerrando conexões de forma segura...`);
  server.close(async () => {
    await prisma.$disconnect();
    console.log('[SHUTDOWN] Servidor e conexões de banco finalizadas.');
    process.exit(0);
  });
  server.closeIdleConnections?.();
  setTimeout(() => server.closeAllConnections?.(), 1000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default app;
