# ========================================================================
# BEAUTY STUDIO OS 2.0 — DOCKERFILE MULTI-STAGE ENTERPRISE (NODE 22 LTS)
# Optimized COPY --chown (zero slow recursive chown), Non-Root, Prisma + Vite
# ========================================================================

# --- ESTÁGIO 1: DEPENDÊNCIAS & COMPILAÇÃO PRISMA ---
FROM node:22-alpine AS deps
WORKDIR /app

RUN apk add --no-cache libc6-compat openssl

COPY package.json package-lock.json ./
COPY prisma ./prisma/

RUN npm ci
RUN npx prisma generate

# --- ESTÁGIO 2: BUILD DO FRONTEND VITE ---
FROM node:22-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# --- ESTÁGIO 3: RUNNER DE PRODUÇÃO SLIM (NON-ROOT) ---
FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache openssl curl \
  && addgroup -g 1001 -S nodejs \
  && adduser -S nodejs -u 1001 -G nodejs

ENV NODE_ENV=production
ENV PORT=80
ENV TZ=America/Sao_Paulo

# Copia já com ownership correto (evita chown -R lento e duplicação de camada)
COPY --chown=nodejs:nodejs package.json package-lock.json ./
COPY --from=deps --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=deps --chown=nodejs:nodejs /app/prisma ./prisma
COPY --chown=nodejs:nodejs server/ ./server/
COPY --chown=nodejs:nodejs scripts/ ./scripts/
COPY --from=builder --chown=nodejs:nodejs /app/dist ./dist

USER nodejs

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://localhost:80/health || exit 1

CMD ["node", "server/index.js"]
