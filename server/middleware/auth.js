// ========================================================================
// BEAUTY STUDIO OS 2.0 — AUTHENTICATION & RBAC MIDDLEWARE
// ========================================================================

import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../lib/prisma.js';

const WEAK_SECRETS = new Set([
  'camilalash_enterprise_jwt_secret_super_secure_key_2026',
  'camilalash_refresh_secret_key_2026',
  'camilalash_dev_jwt_secret_only_for_local_testing_2026',
  'CHANGE_ME',
]);

// Obtenção e validação de secrets
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  process.env.REFRESH_TOKEN_SECRET ||
  (JWT_SECRET ? JWT_SECRET + '_refresh' : null);

if (process.env.NODE_ENV === 'production') {
  if (!JWT_SECRET || JWT_SECRET.length < 32 || WEAK_SECRETS.has(JWT_SECRET)) {
    console.error('FATAL: JWT_SECRET não configurado, padrão inseguro ou muito fraco para produção (mínimo 32 caracteres).');
    process.exit(1);
  }
  if (!JWT_REFRESH_SECRET || JWT_REFRESH_SECRET.length < 32 || WEAK_SECRETS.has(JWT_REFRESH_SECRET)) {
    console.error('FATAL: JWT_REFRESH_SECRET não configurado, padrão inseguro ou muito fraco para produção (mínimo 32 caracteres).');
    process.exit(1);
  }
}

const EFFECTIVE_JWT_SECRET = JWT_SECRET || 'camilalash_dev_jwt_secret_only_for_local_testing_2026';
const EFFECTIVE_REFRESH_SECRET = JWT_REFRESH_SECRET || (EFFECTIVE_JWT_SECRET + '_refresh');

const VALID_AUDIT_ACTIONS = new Set(['CREATE', 'UPDATE', 'DELETE', 'VIEW', 'EXPORT', 'LOGIN', 'LOGOUT']);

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
    {
      expiresIn: '15m',
      issuer: 'beauty-studio-os',
      audience: 'beauty-studio-os-api',
    }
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
    {
      expiresIn: '7d',
      issuer: 'beauty-studio-os',
      audience: 'beauty-studio-os-api',
    }
  );
}

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Acesso negado. Token de autenticação não fornecido.' });
  }

  const token = authHeader.split(' ')[1];
  if (!token || token === 'undefined' || token === 'null') {
    return res.status(401).json({ error: 'Token de autenticação inválido.' });
  }

  try {
    const decoded = jwt.verify(token, EFFECTIVE_JWT_SECRET, {
      issuer: 'beauty-studio-os',
      audience: 'beauty-studio-os-api',
    });

    if (decoded.tokenType !== 'access' || !decoded.userId || !decoded.organizationId) {
      return res.status(401).json({ error: 'Token inválido para esta operação.' });
    }

    // Revalida status do usuário, papel atual e status da organização no banco
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        full_name: true,
        role: true,
        is_active: true,
        organization_id: true,
        organization: { select: { is_active: true } },
      },
    });

    if (!dbUser || !dbUser.is_active || !dbUser.organization?.is_active) {
      return res.status(401).json({ error: 'Sessão encerrada: usuário ou organização inativa.' });
    }

    if (dbUser.organization_id !== decoded.organizationId) {
      return res.status(401).json({ error: 'Token inválido para a organização atual.' });
    }

    req.user = {
      userId: dbUser.id,
      organizationId: dbUser.organization_id,
      email: dbUser.email,
      role: dbUser.role,
      fullName: dbUser.full_name,
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Sessão expirada.', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Token inválido ou revogado.' });
  }
}

export function authorize(...allowedRoles) {
  const flatRoles = allowedRoles.flat();
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    if (flatRoles.length && !flatRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Acesso restrito. Seu perfil não possui permissão para esta operação.',
        requiredRoles: flatRoles,
      });
    }

    next();
  };
}

export async function logAudit(
  orgId,
  userId,
  actorName,
  entityType,
  entityId,
  action,
  oldValues = null,
  newValues = null,
  req = null
) {
  try {
    const rawIp = req ? (req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1') : 'system';
    const cleanIp = typeof rawIp === 'string' ? rawIp.split(',')[0].trim().slice(0, 100) : '127.0.0.1';
    const normalizedAction = VALID_AUDIT_ACTIONS.has(String(action).toUpperCase())
      ? String(action).toUpperCase()
      : 'UPDATE';

    await prisma.auditLog.create({
      data: {
        organization_id: orgId,
        user_id: userId || null,
        actor_name: actorName || 'Sistema',
        entity_type: String(entityType || 'system').slice(0, 60),
        entity_id: entityId ? String(entityId).slice(0, 64) : null,
        action: normalizedAction,
        old_values: oldValues,
        new_values: newValues,
        ip_address: cleanIp,
      },
    });
  } catch (err) {
    console.error('[AUDIT_ERROR] Failed to record audit log:', err.message);
  }
}

export { EFFECTIVE_JWT_SECRET as JWT_SECRET, EFFECTIVE_REFRESH_SECRET as JWT_REFRESH_SECRET };
