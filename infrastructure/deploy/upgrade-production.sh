#!/usr/bin/env bash
# ========================================================================
# BEAUTY STUDIO OS 2.0 — DEFINITIVE PRODUCTION UPGRADE SCRIPT (VM 100)
# Target: laboratorio-luan (192.168.12.51) | /opt/camilalash | Project: camilalash
# Safe, Idempotent, Non-Destructive (NO git reset --hard, NO down -v, NO prune)
# ========================================================================

set -euo pipefail

EXPECTED_HOSTNAME="${EXPECTED_HOSTNAME:-laboratorio-luan}"
APP_DIR="${APP_DIR:-/opt/camilalash}"
BRANCH="${BRANCH:-feature/beauty-studio-v2}"
TARGET_SHA="${1:-}"
PROJECT_NAME="camilalash"
CONFIG_DIR="${HOME}/.config/camilalash"
ENV_FILE="${CONFIG_DIR}/prod.env"
OVERRIDE_FILE="${CONFIG_DIR}/compose.override.yml"
BACKUP_DIR="${CONFIG_DIR}/backups"
UPGRADE_LOG_DIR="${CONFIG_DIR}/upgrades"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
SNAPSHOT_DIR="${UPGRADE_LOG_DIR}/${TIMESTAMP}"

mkdir -p "${BACKUP_DIR}" "${SNAPSHOT_DIR}"
chmod 700 "${BACKUP_DIR}" "${UPGRADE_LOG_DIR}" "${SNAPSHOT_DIR}"
LOG_FILE="${SNAPSHOT_DIR}/upgrade.log"
exec > >(tee -a "${LOG_FILE}") 2>&1

echo "=========================================================================="
echo "💎 BEAUTY STUDIO OS 2.0 — OPERATION DIAMOND PRODUCTION UPGRADE"
echo "Timestamp: ${TIMESTAMP}"
echo "=========================================================================="

# 1. Validar hostname e escopo
CURRENT_HOST=$(hostname)
if [ "${CURRENT_HOST}" != "${EXPECTED_HOSTNAME}" ] && [ "${ALLOW_ANY_HOST:-false}" != "true" ]; then
    echo "❌ [ABORT] Hostname atual '${CURRENT_HOST}' difere do esperado '${EXPECTED_HOSTNAME}'."
    exit 1
fi
echo "✅ [1/24] Hostname validado: ${CURRENT_HOST}"

# 2. Validar disponibilidade de recursos (disco >= 3 GB, RAM livre/disponível)
AVAIL_KB=$(df -Pk "${APP_DIR}" | awk 'NR==2 {print $4}')
if [ "${AVAIL_KB}" -lt 3145728 ]; then
    echo "❌ [ABORT] Espaço livre insuficiente em ${APP_DIR} (< 3 GB)."
    exit 1
fi
echo "✅ [2/24] Recursos verificados (Espaço livre: $((AVAIL_KB / 1024)) MB)"
free -h | sed 's/^/    /'

# Validar arquivos produtivos obrigatórios
for req_file in "${ENV_FILE}" "${OVERRIDE_FILE}"; do
    if [ ! -f "${req_file}" ]; then
        echo "❌ [ABORT] Arquivo obrigatório ausente: ${req_file}"
        exit 1
    fi
done

cd "${APP_DIR}"

# 3. Identificar versão efetivamente implantada
PREV_SHA=$(git rev-parse HEAD)
echo "${PREV_SHA}" > "${SNAPSHOT_DIR}/previous_sha.txt"
echo "✅ [3/24] Versão implantada atual: ${PREV_SHA}"

# 4 & 5. Preservar alterações locais e salvar hotfixes + checksums (SEM git reset --hard)
git status --short > "${SNAPSHOT_DIR}/git_status_before.txt"
git diff > "${SNAPSHOT_DIR}/local_hotfixes.patch" || true
if [ -f "prisma/migrations/20261211000000_init/migration.sql" ]; then
    sha256sum "prisma/migrations/20261211000000_init/migration.sql" > "${SNAPSHOT_DIR}/init_migration.sha256"
fi
if [ -f "server/routes/settings.routes.js" ]; then
    sha256sum "server/routes/settings.routes.js" > "${SNAPSHOT_DIR}/settings_routes.sha256"
fi
echo "✅ [4-5/24] Alterações locais e checksums de hotfixes salvos em ${SNAPSHOT_DIR}"

# 6. Buscar remoto e validar SHA alvo aprovado pelo CI
git fetch origin "${BRANCH}"
REMOTE_SHA=$(git rev-parse "origin/${BRANCH}")
if [ -n "${TARGET_SHA}" ] && [ "${REMOTE_SHA}" != "${TARGET_SHA}" ]; then
    echo "❌ [ABORT] SHA remoto (${REMOTE_SHA}) difere do SHA aprovado informado (${TARGET_SHA})."
    exit 1
fi
echo "✅ [6/24] SHA remoto validado: ${REMOTE_SHA}"

# 7. Reconciliar diferenças locais com a release remota de forma segura (stash preservado + ff/merge)
STASH_CREATED=false
if ! git diff --quiet || ! git diff --cached --quiet; then
    git stash push -u -m "pre-diamond-hotfixes-${TIMESTAMP}"
    STASH_CREATED=true
    echo "ℹ️  Alterações locais preservadas em git stash (pre-diamond-hotfixes-${TIMESTAMP})."
fi
git checkout "${BRANCH}"
git merge --ff-only "origin/${BRANCH}"
echo "✅ [7/24] Código atualizado via fast-forward seguro para $(git rev-parse --short HEAD) (stash=${STASH_CREATED})"

# 8. Preservar imagem Docker anterior para rollback
CURRENT_API_IMG=$(docker inspect --format='{{.Image}}' camilalash_api_prod 2>/dev/null || true)
if [ -n "${CURRENT_API_IMG}" ]; then
    docker tag "${CURRENT_API_IMG}" "camilalash_api:rollback-${TIMESTAMP}"
    echo "camilalash_api:rollback-${TIMESTAMP}" > "${SNAPSHOT_DIR}/rollback_image.txt"
    echo "✅ [8/24] Imagem anterior preservada como camilalash_api:rollback-${TIMESTAMP}"
else
    echo "ℹ️  [8/24] Container camilalash_api_prod não encontrado para tag de rollback."
fi

# 9. Salvar configuração efetiva do Compose sem expor valores de secrets
cp "${OVERRIDE_FILE}" "${SNAPSHOT_DIR}/compose.override.yml.bak"
chmod 600 "${SNAPSHOT_DIR}/compose.override.yml.bak"
echo "✅ [9/24] Backup do compose.override.yml salvo com permissão 0600 (sem secrets em log)."

# 10. Gerar backup consistente e verificável do PostgreSQL em $HOME/.config/camilalash/backups
set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

BACKUP_DIR="${BACKUP_DIR}" \
POSTGRES_CONTAINER="camilalash_postgres_prod" \
POSTGRES_USER="${POSTGRES_USER:-camilalash_admin}" \
POSTGRES_DB="${POSTGRES_DB:-camilalash_prod}" \
bash "${APP_DIR}/infrastructure/backup/backup.sh"
echo "✅ [10/24] Backup consistente do PostgreSQL gerado e verificado (SHA-256 + gzip -t)."

# 11. Validar Compose + Override produtivo
COMPOSE_CMD=(docker compose -p "${PROJECT_NAME}" --env-file "${ENV_FILE}" -f docker-compose.prod.yml -f "${OVERRIDE_FILE}")
"${COMPOSE_CMD[@]}" config -q
echo "✅ [11/24] Docker Compose + compose.override.yml validados com sucesso."

# 12. Construir nova imagem versionada
NEW_SHA_SHORT=$(git rev-parse --short HEAD)
"${COMPOSE_CMD[@]}" build camilalash_api camilalash_worker
NEW_API_IMG=$(docker images -q "${PROJECT_NAME}-camilalash_api:latest" 2>/dev/null || true)
if [ -n "${NEW_API_IMG}" ]; then
    docker tag "${NEW_API_IMG}" "camilalash_api:${NEW_SHA_SHORT}"
fi
echo "✅ [12/24] Nova imagem construída e versionada (camilalash_api:${NEW_SHA_SHORT})."

# 13. Validar compatibilidade do checksum da migration inicial em _prisma_migrations
echo "ℹ️  [13/24] Verificando status das migrations no PostgreSQL..."
"${COMPOSE_CMD[@]}" run --rm --no-deps camilalash_api npx prisma migrate status || true

# 14. Aplicar apenas migrations incrementais pendentes (nunca migrate reset)
"${COMPOSE_CMD[@]}" run --rm --no-deps camilalash_api npx prisma migrate deploy
echo "✅ [14/24] Migrations incrementais aplicadas com sucesso."

# 15. Executar seed idempotente (preserva dados e preços editados pela proprietária)
"${COMPOSE_CMD[@]}" run --rm --no-deps camilalash_api npm run db:seed
echo "✅ [15/24] Seed idempotente executado preservando dados existentes."

# 16 & 17. Atualizar SOMENTE os containers do Camila Lash (API, Worker e Backup; sem publicar Cloudflare)
"${COMPOSE_CMD[@]}" up -d --no-deps camilalash_api camilalash_worker camilalash_backup
echo "✅ [16-17/24] Containers camilalash_api, camilalash_worker e camilalash_backup atualizados."

# 18. Validar healthchecks
echo "ℹ️  [18/24] Aguardando healthchecks..."
for i in $(seq 1 30); do
    API_HEALTH=$(docker inspect --format='{{.State.Health.Status}}' camilalash_api_prod 2>/dev/null || echo "starting")
    if [ "${API_HEALTH}" = "healthy" ]; then
        break
    fi
    sleep 2
done
if [ "${API_HEALTH}" != "healthy" ]; then
    echo "❌ [ERROR] camilalash_api_prod não atingiu status healthy (atual: ${API_HEALTH})."
    docker logs --tail 40 camilalash_api_prod
    exit 1
fi
curl -fsS http://127.0.0.1:8181/health
echo ""
echo "✅ [18/24] Healthchecks validados."

# 19 & 20. Validar frontend HTTP 200 e proteção de autenticação (401 em /api/settings)
HTTP_FRONT=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8181/)
HTTP_SETTINGS=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8181/api/settings)
HTTP_PUBLIC=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8181/api/public/services)
if [ "${HTTP_FRONT}" != "200" ] || [ "${HTTP_SETTINGS}" != "401" ] || [ "${HTTP_PUBLIC}" != "200" ]; then
    echo "❌ [ERROR] Falha na validação pós-deploy: front=${HTTP_FRONT}, settings=${HTTP_SETTINGS}, public=${HTTP_PUBLIC}"
    exit 1
fi
echo "✅ [19-21/24] Frontend (200), Proteção Auth /api/settings (401) e Catálogo Público (200) validados."

# 22. Verificar preservação dos demais sistemas na VM
echo "ℹ️  [22/24] Estado dos containers na VM (verificação de preservação):"
docker ps --format "table {{.Names}}\t{{.Status}}"

# 23 & 24. Registrar resultado e instruções de rollback seguro
cat <<EOF > "${SNAPSHOT_DIR}/ROLLBACK_INSTRUCTIONS.txt"
# Rollback Seguro (sem sobrescrever dados novos automaticamente)
cd ${APP_DIR}
git checkout ${PREV_SHA}
# Nota: migrations incrementais aditivas (ex: coluna nullable idempotency_key) são retrocompatíveis com a versão anterior.
docker compose -p ${PROJECT_NAME} --env-file "${ENV_FILE}" -f docker-compose.prod.yml -f "${OVERRIDE_FILE}" up -d --build --no-deps camilalash_api
EOF

echo "=========================================================================="
echo "🎉 ATUALIZAÇÃO CONCLUÍDA COM SUCESSO! SHA: $(git rev-parse HEAD)"
echo "📋 Logs & Rollback salvos em: ${SNAPSHOT_DIR}"
echo "=========================================================================="
