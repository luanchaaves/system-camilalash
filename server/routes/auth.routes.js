// ========================================================================
// BEAUTY STUDIO OS 2.0 — AUTHENTICATION ROUTES
// Real Password Verification, JWT Issuance, Refresh Rotation & Audit
// ========================================================================

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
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
  email: z.string().email('E-mail inválido'),
  password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres'),
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors[0].message });
    }

    const { email, password } = parseResult.data;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    if (!user || !user.is_active) {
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

    // Salva o hash do refresh token no banco de dados com validade de 7 dias
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await prisma.refreshToken.create({
      data: {
        user_id: user.id,
        token_hash: refreshTokenHash,
        expires_at: expiresAt,
      },
    });

    // Atualizar último login
    await prisma.user.update({
      where: { id: user.id },
      data: { last_login_at: new Date() },
    });

    await logAudit(user.organization_id, user.id, user.full_name, 'user', user.id, 'LOGIN', null, null, req);

    res.json({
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
    console.error('[AUTH_LOGIN_ERROR]', err);
    res.status(500).json({ error: 'Erro interno ao processar autenticação.' });
  }
});

// POST /api/auth/refresh (Rotação de Refresh Token com Detecção de Reuso)
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token não fornecido.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Refresh token inválido ou expirado.' });
    }

    if (decoded.tokenType !== 'refresh') {
      return res.status(401).json({ error: 'Tipo de token inválido.' });
    }

    const tokenHash = hashToken(refreshToken);
    const storedToken = await prisma.refreshToken.findUnique({
      where: { token_hash: tokenHash },
      include: { user: { include: { organization: true } } },
    });

    if (!storedToken) {
      return res.status(401).json({ error: 'Refresh token não encontrado.' });
    }

    // Detecção de Reuso de Token Revogado (Alerta de Segurança)
    if (storedToken.revoked_at || storedToken.expires_at < new Date()) {
      // Se um token revogado for reutilizado, revoga todos os tokens deste usuário por segurança
      await prisma.refreshToken.updateMany({
        where: { user_id: storedToken.user_id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
      return res.status(401).json({ error: 'Token revogado. Por segurança, faça login novamente.' });
    }

    // Revoga o token atual (Rotação)
    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revoked_at: new Date() },
    });

    const user = storedToken.user;
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Usuário inativo ou não encontrado.' });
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

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await prisma.refreshToken.create({
      data: {
        user_id: user.id,
        token_hash: newRefreshTokenHash,
        expires_at: expiresAt,
      },
    });

    res.json({
      token: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (err) {
    console.error('[AUTH_REFRESH_ERROR]', err);
    res.status(500).json({ error: 'Erro ao renovar sessão.' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      await prisma.refreshToken.updateMany({
        where: { token_hash: tokenHash, revoked_at: null },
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

    if (!user || !user.is_active) {
      return res.status(404).json({ error: 'Usuário não encontrado ou inativo.' });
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
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: 'Informe seu e-mail cadastrado.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Retorna sucesso para evitar enumeração de usuários
      return res.json({
        message: 'Se este e-mail estiver cadastrado, as instruções de recuperação foram enviadas.',
      });
    }

    // Em produção, dispararia e-mail via provedor SMTP configurado
    // O token NUNCA é retornado na resposta HTTP nem impresso em logs abertos
    res.json({
      message: 'Se este e-mail estiver cadastrado, as instruções de recuperação foram enviadas.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao processar solicitação de recuperação.' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Token ou nova senha inválida (mínimo 8 caracteres).' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.tokenType !== 'pwd_reset') {
      return res.status(400).json({ error: 'Token inválido para esta operação.' });
    }

    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(newPassword, salt);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: decoded.userId },
        data: { password_hash },
      }),
      // Revoga todas as sessões anteriores
      prisma.refreshToken.updateMany({
        where: { user_id: decoded.userId, revoked_at: null },
        data: { revoked_at: new Date() },
      }),
    ]);

    res.json({ message: 'Senha redefinida com sucesso! Você já pode realizar login.' });
  } catch (err) {
    res.status(400).json({ error: 'Token expirado ou inválido.' });
  }
});

export default router;
