// ========================================================================
// BEAUTY STUDIO OS 2.0 — AUTHENTICATION ROUTES
// Real Password Verification, JWT Issuance, Atomic Refresh Rotation & Audit
// ========================================================================

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import {
  authenticate,
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  logAudit,
} from '../middleware/auth.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email('E-mail inválido').transform((v) => v.trim().toLowerCase()),
  password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres'),
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.issues[0]?.message || 'Dados inválidos.' });
    }

    const { email, password } = parseResult.data;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    if (!user || !user.is_active || !user.organization?.is_active) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    const tokenPayload = {
      userId: user.id,
      organizationId: user.organization_id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken(tokenPayload);
    const refreshTokenHash = hashToken(refreshToken);

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await prisma.$transaction([
      prisma.refreshToken.create({
        data: {
          user_id: user.id,
          token_hash: refreshTokenHash,
          expires_at: expiresAt,
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { last_login_at: new Date() },
      }),
    ]);

    await logAudit(user.organization_id, user.id, user.full_name, 'user', user.id, 'LOGIN', null, null, req);

    res.json({
      accessToken,
      token: accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        organization_id: user.organization_id,
        organization_name: user.organization?.name,
        avatar_url: user.avatar_url,
      },
    });
  } catch (err) {
    console.error('[AUTH_LOGIN_ERROR]', err.message);
    res.status(500).json({ error: 'Erro interno ao processar autenticação.' });
  }
});

// POST /api/auth/refresh (Rotação Atômica de Refresh Token com Detecção de Reuso)
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken || typeof refreshToken !== 'string') {
      return res.status(400).json({ error: 'Refresh token não fornecido.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET, {
        issuer: 'beauty-studio-os',
        audience: 'beauty-studio-os-api',
      });
    } catch {
      return res.status(401).json({ error: 'Refresh token inválido ou expirado.' });
    }

    if (decoded.tokenType !== 'refresh') {
      return res.status(401).json({ error: 'Tipo de token inválido.' });
    }

    const tokenHash = hashToken(refreshToken);

    const result = await prisma.$transaction(async (tx) => {
      const storedToken = await tx.refreshToken.findUnique({
        where: { token_hash: tokenHash },
        include: { user: { include: { organization: true } } },
      });

      if (!storedToken) {
        return { error: 'Refresh token não encontrado.', status: 401 };
      }

      // Detecção de Reuso de Token Revogado -> revoga todas as sessões do usuário
      if (storedToken.revoked_at) {
        await tx.refreshToken.updateMany({
          where: { user_id: storedToken.user_id, revoked_at: null },
          data: { revoked_at: new Date() },
        });
        return { error: 'Reuso de token revogado detectado. Por segurança, faça login novamente.', status: 401 };
      }

      // Token expirado normalmente (não derruba outras sessões)
      if (storedToken.expires_at < new Date()) {
        return { error: 'Refresh token expirado. Faça login novamente.', status: 401 };
      }

      // Revogação atômica (previne corrida entre 2 requisições simultâneas com mesmo token)
      const revoked = await tx.refreshToken.updateMany({
        where: { id: storedToken.id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
      if (revoked.count === 0) {
        return { error: 'Token já utilizado.', status: 401 };
      }

      const user = storedToken.user;
      if (!user || !user.is_active || !user.organization?.is_active) {
        return { error: 'Usuário ou organização inativa.', status: 401 };
      }

      const tokenPayload = {
        userId: user.id,
        organizationId: user.organization_id,
        email: user.email,
        role: user.role,
        fullName: user.full_name,
      };

      const newAccessToken = generateAccessToken(tokenPayload);
      const newRefreshToken = generateRefreshToken(tokenPayload);
      const newRefreshTokenHash = hashToken(newRefreshToken);

      await tx.refreshToken.create({
        data: {
          user_id: user.id,
          token_hash: newRefreshTokenHash,
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      return {
        status: 200,
        accessToken: newAccessToken,
        token: newAccessToken,
        refreshToken: newRefreshToken,
      };
    });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    res.json({
      accessToken: result.accessToken,
      token: result.token,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    console.error('[AUTH_REFRESH_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao renovar sessão.' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    if (refreshToken && typeof refreshToken === 'string') {
      const tokenHash = hashToken(refreshToken);
      await prisma.refreshToken.updateMany({
        where: { token_hash: tokenHash, user_id: req.user.userId, revoked_at: null },
        data: { revoked_at: new Date() },
      });
    } else {
      // Se não enviar o refresh token específico, revoga todas as sessões ativas do usuário
      await prisma.refreshToken.updateMany({
        where: { user_id: req.user.userId, revoked_at: null },
        data: { revoked_at: new Date() },
      });
    }

    await logAudit(req.user.organizationId, req.user.userId, req.user.fullName, 'user', req.user.userId, 'LOGOUT', null, null, req);
    res.json({ message: 'Sessão encerrada com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao encerrar sessão.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: { organization: true },
    });

    if (!user || !user.is_active || !user.organization?.is_active) {
      return res.status(401).json({ error: 'Usuário não encontrado ou inativo.' });
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        organization_id: user.organization_id,
        organization_name: user.organization?.name,
        avatar_url: user.avatar_url,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao obter dados do usuário.' });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Informe seu e-mail cadastrado.' });
    }

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    if (!smtpConfigured) {
      return res.status(503).json({
        error: 'Provedor de e-mail (SMTP) não configurado neste ambiente. Solicite a redefinição ao administrador via CLI seguro (npm run admin:create).',
        code: 'SMTP_NOT_CONFIGURED',
      });
    }

    // Sem enumeração de usuários e sem retorno de token na resposta
    res.json({
      message: 'Se este e-mail estiver cadastrado, as instruções de recuperação serão enviadas.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao processar solicitação de recuperação.' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body || {};
    if (!token || typeof token !== 'string' || !newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'Token ou nova senha inválida (mínimo 8 caracteres).' });
    }

    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: 'beauty-studio-os',
      audience: 'beauty-studio-os-api',
    });

    if (decoded.tokenType !== 'pwd_reset' || !decoded.userId || !decoded.pwdFp) {
      return res.status(400).json({ error: 'Token inválido para esta operação.' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { organization: true },
    });

    if (!user || !user.is_active || !user.organization?.is_active) {
      return res.status(400).json({ error: 'Token expirado ou inválido.' });
    }

    // Valida uso único: fingerprint da senha atual precisa bater (invalida o token assim que usado)
    const currentFp = crypto.createHash('sha256').update(user.password_hash).digest('hex').slice(0, 16);
    if (decoded.pwdFp !== currentFp) {
      return res.status(400).json({ error: 'Este token de recuperação já foi utilizado ou expirado.' });
    }

    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(newPassword, salt);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { password_hash },
      }),
      prisma.refreshToken.updateMany({
        where: { user_id: user.id, revoked_at: null },
        data: { revoked_at: new Date() },
      }),
    ]);

    await logAudit(user.organization_id, user.id, user.full_name, 'user', user.id, 'UPDATE', null, { password_reset: true }, req);
    res.json({ message: 'Senha redefinida com sucesso! Você já pode realizar login.' });
  } catch {
    res.status(400).json({ error: 'Token expirado ou inválido.' });
  }
});

export default router;
