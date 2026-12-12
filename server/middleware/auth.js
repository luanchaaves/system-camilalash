// ========================================================================
// BEAUTY STUDIO OS 2.0 — AUTHENTICATION & RBAC MIDDLEWARE
// ========================================================================

import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../lib/prisma.js';

// Obtenção e validação de secrets
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || (JWT_SECRET ? JWT_SECRET + '_refresh' : null);

if (process.env.NODE_ENV === 'production' && (!JWT_SECRET || JWT_SECRET.length < 32)) {
  console.error('FATAL: JWT_SECRET não configurado ou muito fraco para ambiente de produção (mínimo 32 caracteres).');
  process.exit(1);
}

const EFFECTIVE_JWT_SECRET = JWT_SECRET || 'camilalash_dev_jwt_secret_only_for_local_testing_2026';
const EFFECTIVE_REFRESH_SECRET = JWT_REFRESH_SECRET || (EFFECTIVE_JWT_SECRET + '_refresh');

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateAccessToken(payload) {
  return jwt.sign(
    {
      userId: payload.userId,
      organizationId: payload.organizationId,
      email: payload.email,
      role: payload.role,
      fullName: payload.fullName,
      tokenType: 'access',
    },
    EFFECTIVE_JWT_SECRET,
    { expiresIn: '15m' }
  );
}

export function generateRefreshToken(payload) {
  return jwt.sign(
    {
      userId: payload.userId,
      organizationId: payload.organizationId,
      tokenType: 'refresh',
      jti: crypto.randomUUID(),
    },
    EFFECTIVE_REFRESH_SECRET,
    { expiresIn: '7d' }
  );
}

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Acesso negado. Token de autenticação não fornecido.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, EFFECTIVE_JWT_SECRET);
    
    if (decoded.tokenType !== 'access') {
      return res.status(401).json({ error: 'Token inválido para esta operação.' });
    }

    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Sessão expirada.', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Token inválido ou revogado.' });
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    if (allowedRoles.length && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Acesso restrito. Seu perfil não possui permissão para esta operação.',
        requiredRoles: allowedRoles,
      });
    }

    next();
  };
}

export async function logAudit(orgId, userId, actorName, entityType, entityId, action, oldValues = null, newValues = null, req = null) {
  try {
    const ip = req ? (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1') : 'system';
    await prisma.auditLog.create({
      data: {
        organization_id: orgId,
        user_id: userId,
        actor_name: actorName || 'Sistema',
        entity_type: entityType,
        entity_id: entityId ? String(entityId) : null,
        action: action,
        old_values: oldValues,
        new_values: newValues,
        ip_address: typeof ip === 'string' ? ip.slice(0, 100) : '127.0.0.1',
      },
    });
  } catch (err) {
    console.error('[AUDIT_ERROR] Failed to record audit log:', err.message);
  }
}

export { EFFECTIVE_JWT_SECRET as JWT_SECRET, EFFECTIVE_REFRESH_SECRET as JWT_REFRESH_SECRET };
