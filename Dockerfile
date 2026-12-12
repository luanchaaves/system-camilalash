# ========================================================================
# BEAUTY STUDIO OS 2.0 — DOCKERFILE MULTI-STAGE ENTERPRISE
# Node.js 20 LTS + PostgreSQL Prisma Engine + BullMQ + Vite SPA
# ========================================================================

# --- ESTÁGIO 1: DEPENDÊNCIAS & COMPILAÇÃO PRISMA ---
FROM node:20-alpine AS deps
WORKDIR /app

RUN apk add --no-cache libc6-compat openssl

COPY package.json package-lock.json ./
COPY prisma ./prisma/

RUN npm ci
RUN npx prisma generate

# --- ESTÁGIO 2: BUILD DO FRONTEND VITE ---
FROM node:20-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# --- ESTÁGIO 3: RUNNER DE PRODUÇÃO SLIM ---
FROM node:20-alpine AS runner
WORKDIR /app

RUN apk add --no-cache openssl curl

ENV NODE_ENV=production
ENV PORT=80

COPY package.json package-lock.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma ./prisma
COPY server/ ./server/
COPY scripts/ ./scripts/
COPY --from=builder /app/dist ./dist

# Usuário sem privilégios de root para segurança OWASP
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001 -G nodejs
RUN chown -R nodejs:nodejs /app
USER nodejs

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:80/health || exit 1

CMD ["node", "server/index.js"]
