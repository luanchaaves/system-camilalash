// ========================================================================
// BEAUTY STUDIO OS 2.0 — AUTHENTICATION & RBAC MIDDLEWARE
// ========================================================================

import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';

const JWT_SECRET = process.env.JWT_SECRET || 'camilalash_super_secret_jwt_key_2026';

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Acesso negado. Token de autenticação não fornecido.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.', code: 'TOKEN_EXPIRED' });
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

export { JWT_SECRET };
