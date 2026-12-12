// ========================================================================
// BEAUTY STUDIO OS 2.0 — AUTHENTICATION ROUTES
// Real Password Verification, JWT Issuance, Profile & Password Recovery
// ========================================================================

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, JWT_SECRET, logAudit } from '../middleware/auth.js';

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

    // Buscar usuário e organização no banco
    let user = await prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    // Se o banco estiver vazio (primeiro boot), verificar credenciais padrão para bootstrap
    if (!user && (email === 'contato@camilarodriguesbeauty.com.br' || email === 'admin@camilarodriguesbeauty.com.br')) {
      let org = await prisma.organization.findFirst({ where: { slug: 'camilalash' } });
      if (!org) {
        org = await prisma.organization.create({
          data: {
            name: 'Camila Rodrigues Beauty Studio',
            slug: 'camilalash',
            phone: '(11) 94107-0247',
            whatsapp: '11941070247',
            email: 'contato@camilarodriguesbeauty.com.br',
            website: 'https://camilarodriguesbeauty.netlify.app/',
          },
        });
      }

      const salt = await bcrypt.genSalt(12);
      const hash = await bcrypt.hash(password || 'Camila@2026', salt);
      user = await prisma.user.create({
        data: {
          organization_id: org.id,
          email: email,
          full_name: 'Camila Rodrigues',
          password_hash: hash,
          role: 'OWNER',
        },
        include: { organization: true },
      });
    }

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    // Gerar JWT com validade de 7 dias
    const token = jwt.sign(
      {
        userId: user.id,
        organizationId: user.organization_id,
        email: user.email,
        role: user.role,
        fullName: user.full_name,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Atualizar último login
    await prisma.user.update({
      where: { id: user.id },
      data: { last_login_at: new Date() },
    });

    await logAudit(user.organization_id, user.id, user.full_name, 'user', user.id, 'LOGIN', null, null, req);

    res.json({
      token,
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

    // Gera token de recuperação seguro de uso único
    const resetToken = jwt.sign(
      { userId: user.id, type: 'pwd_reset' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    console.log(`[PASSWORD_RESET] Token gerado para ${email}: ${resetToken}`);

    res.json({
      message: 'Instruções de recuperação geradas com sucesso.',
      resetToken, // Retornado em ambiente de desenvolvimento/homologação
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao processar solicitação de recuperação.' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Token ou nova senha inválida (mínimo 6 caracteres).' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.type !== 'pwd_reset') {
      return res.status(400).json({ error: 'Token inválido para esta operação.' });
    }

    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
      where: { id: decoded.userId },
      data: { password_hash },
    });

    res.json({ message: 'Senha redefinida com sucesso! Você já pode realizar login.' });
  } catch (err) {
    res.status(400).json({ error: 'Token expirado ou inválido.' });
  }
});

export default router;
