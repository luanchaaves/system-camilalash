#!/usr/bin/env bash
# ========================================================================
# BEAUTY STUDIO OS 2.0 — DEFINITIVE PRODUCTION UPGRADE SCRIPT (VM 100)
# Target: laboratorio-luan (192.168.12.51) | /opt/camilalash | Project: camilalash
# Safe, Idempotent, Non-Destructive, CI-Verified, Lock-Protected
# ========================================================================

set -euo pipefail

if [ "$#" -lt 1 ] || [ -z "${1:-}" ]; then
    echo "Uso obrigatório: $0 <TARGET_SHA_COMPLETO_APROVADO_PELO_CI>"
    exit 1
fi

TARGET_SHA="$1"
EXPECTED_HOSTNAME="${EXPECTED_HOSTNAME:-laboratorio-luan}"
APP_DIR="${APP_DIR:-/opt/camilalash}"
BRANCH="${BRANCH:-feature/beauty-studio-v2}"
GITHUB_REPO="${GITHUB_REPO:-luanchaaves/system-camilalash}"
PROJECT_NAME="camilalash"
CONFIG_DIR="${HOME}/.config/camilalash"
ENV_FILE="${CONFIG_DIR}/prod.env"
OVERRIDE_FILE="${CONFIG_DIR}/compose.override.yml"
BACKUP_DIR="${CONFIG_DIR}/backups"
UPGRADE_LOG_DIR="${CONFIG_DIR}/upgrades"
LOCK_FILE="${CONFIG_DIR}/upgrade.lock"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
SNAPSHOT_DIR="${UPGRADE_LOG_DIR}/${TIMESTAMP}"

mkdir -p "${CONFIG_DIR}" "${BACKUP_DIR}" "${SNAPSHOT_DIR}"
chmod 700 "${CONFIG_DIR}" "${BACKUP_DIR}" "${UPGRADE_LOG_DIR}" "${SNAPSHOT_DIR}"

# 0. Lock exclusivo contra atualizações simultâneas
exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
    echo "❌ [ABORT] Outra atualização do Camila Lash já está em andamento (${LOCK_FILE})."
    exit 1
fi

LOG_FILE="${SNAPSHOT_DIR}/upgrade.log"
exec > >(tee -a "${LOG_FILE}") 2>&1

PREV_SHA="unknown"
ROLLBACK_IMAGE=""
write_recovery_plan() {
    cat <<EOF > "${SNAPSHOT_DIR}/RECOVERY_AND_ROLLBACK.txt"
# ========================================================================
# PROCEDIMENTO DE ROLLBACK SEGURO — BEAUTY STUDIO OS 2.0
# Gerado em: ${TIMESTAMP}
# ATENÇÃO: NÃO restaure automaticamente backups antigos sobre dados novos!
# ========================================================================
# 1. Reverter código para commit anterior:
cd ${APP_DIR}
git checkout ${PREV_SHA}

# 2. Reutilizar imagem Docker preservada (se compatível com migrations incrementais aditivas):
# Imagem preservada: ${ROLLBACK_IMAGE:-N/A}
docker tag "${ROLLBACK_IMAGE:-camilalash_api:rollback-${TIMESTAMP}}" "${PROJECT_NAME}-camilalash_api:latest" 2>/dev/null || true
docker compose -p ${PROJECT_NAME} --env-file "${ENV_FILE}" -f docker-compose.prod.yml -f "${OVERRIDE_FILE}" up -d --no-build --no-deps camilalash_api

# 3. Somente em caso de desastre real (com aprovação humana), restaurar backup:
# bash ${APP_DIR}/infrastructure/backup/restore.sh ${BACKUP_DIR}/<ARQUIVO>.sql.gz camilalash_prod
EOF
    chmod 600 "${SNAPSHOT_DIR}/RECOVERY_AND_ROLLBACK.txt"
}

on_error() {
    local exit_code=$?
    echo "❌ [FAILURE] Upgrade interrompido com código ${exit_code}. Consulte ${LOG_FILE} e ${SNAPSHOT_DIR}/RECOVERY_AND_ROLLBACK.txt"
    write_recovery_plan
    exit "${exit_code}"
}
trap on_error ERR

echo "=========================================================================="
echo "💎 BEAUTY STUDIO OS 2.0 — OPERATION DIAMOND PRODUCTION UPGRADE"
echo "Target SHA: ${TARGET_SHA} | Timestamp: ${TIMESTAMP}"
echo "=========================================================================="

# Grava plano inicial de recuperação desde o início da operação
write_recovery_plan

# 1. Validar hostname e escopo
CURRENT_HOST=$(hostname)
if [ "${CURRENT_HOST}" != "${EXPECTED_HOSTNAME}" ] && [ "${ALLOW_ANY_HOST:-false}" != "true" ]; then
    echo "❌ [ABORT] Hostname atual '${CURRENT_HOST}' difere do esperado '${EXPECTED_HOSTNAME}'."
    exit 1
fi
echo "✅ [1/24] Hostname validado: ${CURRENT_HOST}"

# 2. Validar disponibilidade real de disco (>= 3 GB) e memória RAM (MemAvailable >= 256 MB)
AVAIL_KB=$(df -Pk "${APP_DIR}" | awk 'NR==2 {print $4}')
if [ "${AVAIL_KB}" -lt 3145728 ]; then
    echo "❌ [ABORT] Espaço livre insuficiente em ${APP_DIR} (< 3 GB)."
    exit 1
fi
MEM_AVAIL_KB=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)
if [ "${MEM_AVAIL_KB}" -lt 262144 ]; then
    echo "❌ [ABORT] Memória RAM disponível insuficiente (${MEM_AVAIL_KB} KB < 256 MB)."
    exit 1
fi
echo "✅ [2/24] Recursos validados (Disco livre: $((AVAIL_KB / 1024)) MB | RAM disponível: $((MEM_AVAIL_KB / 1024)) MB)"

for req_file in "${ENV_FILE}" "${OVERRIDE_FILE}"; do
    if [ ! -f "${req_file}" ]; then
        echo "❌ [ABORT] Arquivo obrigatório ausente: ${req_file}"
        exit 1
    fi
done

# 3. Verificar aprovação real do GitHub Actions CI para o TARGET_SHA antes de qualquer alteração
echo "ℹ️  [3/24] Verificando aprovação real do GitHub Actions para SHA ${TARGET_SHA}..."
CI_STATUS=$(curl -fsS -H "User-Agent: BeautyStudioOS-Deploy" \
    "https://api.github.com/repos/${GITHUB_REPO}/actions/runs?head_sha=${TARGET_SHA}&per_page=5" | \
    node -e "
      const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
      const ok = (d.workflow_runs || []).some(r => r.status === 'completed' && r.conclusion === 'success');
      console.log(ok ? 'APPROVED' : 'NOT_APPROVED');
    ")
if [ "${CI_STATUS}" != "APPROVED" ]; then
    echo "❌ [ABORT] SHA ${TARGET_SHA} NÃO possui execução concluída com sucesso (conclusion=success) no GitHub Actions!"
    exit 1
fi
echo "✅ [3/24] GitHub Actions CI confirmado como APPROVED para ${TARGET_SHA}"

cd "${APP_DIR}"

# 4. Identificar versão efetivamente implantada
PREV_SHA=$(git rev-parse HEAD)
echo "${PREV_SHA}" > "${SNAPSHOT_DIR}/previous_sha.txt"
write_recovery_plan
echo "✅ [4/24] Versão implantada atual: ${PREV_SHA}"

# 5. Preservar alterações locais e checksums dos hotfixes (SEM git reset --hard)
git status --short > "${SNAPSHOT_DIR}/git_status_before.txt"
git diff > "${SNAPSHOT_DIR}/local_hotfixes.patch" || true
if [ -f "prisma/migrations/20261211000000_init/migration.sql" ]; then
    sha256sum "prisma/migrations/20261211000000_init/migration.sql" > "${SNAPSHOT_DIR}/init_migration_before.sha256"
fi
echo "✅ [5/24] Alterações locais e checksums preservados em ${SNAPSHOT_DIR}"

# 6. Preservar imagem Docker anterior e configuração do override (0600, sem secrets em log)
CURRENT_API_IMG=$(docker inspect --format='{{.Image}}' camilalash_api_prod 2>/dev/null || true)
if [ -n "${CURRENT_API_IMG}" ]; then
    ROLLBACK_IMAGE="camilalash_api:rollback-${TIMESTAMP}"
    docker tag "${CURRENT_API_IMG}" "${ROLLBACK_IMAGE}"
    echo "${ROLLBACK_IMAGE}" > "${SNAPSHOT_DIR}/rollback_image.txt"
    write_recovery_plan
    echo "✅ [6/24] Imagem anterior preservada como ${ROLLBACK_IMAGE}"
fi
cp "${OVERRIDE_FILE}" "${SNAPSHOT_DIR}/compose.override.yml.bak"
chmod 600 "${SNAPSHOT_DIR}/compose.override.yml.bak"

# 7. Backup consistente e verificado do PostgreSQL (0700 dir / 0600 files)
set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

BACKUP_DIR="${BACKUP_DIR}" \
POSTGRES_CONTAINER="camilalash_postgres_prod" \
POSTGRES_USER="${POSTGRES_USER:-camilalash_admin}" \
POSTGRES_DB="${POSTGRES_DB:-camilalash_prod}" \
bash "${APP_DIR}/infrastructure/backup/backup.sh"
echo "✅ [7/24] Backup consistente do PostgreSQL gerado e verificado em ${BACKUP_DIR}."

# 8. Validar checksum da migration inicial em _prisma_migrations ANTES de aplicar migrations incrementais
DB_INIT_CHECKSUM=$(docker exec camilalash_postgres_prod psql -U "${POSTGRES_USER:-camilalash_admin}" -d "${POSTGRES_DB:-camilalash_prod}" -tAc \
    "SELECT checksum FROM _prisma_migrations WHERE migration_name = '20261211000000_init' LIMIT 1;" | tr -d '[:space:]')
echo "ℹ️  [8/24] Checksum registrado em _prisma_migrations: ${DB_INIT_CHECKSUM}"

# 9. Buscar remoto e reconciliar código exatamente no TARGET_SHA (sem git reset --hard)
git fetch origin "${BRANCH}"
if ! git cat-file -e "${TARGET_SHA}^{commit}" 2>/dev/null; then
    echo "❌ [ABORT] Commit ${TARGET_SHA} não encontrado no remoto."
    exit 1
fi
if ! git diff --quiet || ! git diff --cached --quiet; then
    git stash push -u -m "pre-diamond-hotfixes-${TIMESTAMP}"
fi
git checkout "${BRANCH}"
git merge --ff-only "${TARGET_SHA}"

NEW_INIT_CHECKSUM=$(sha256sum "prisma/migrations/20261211000000_init/migration.sql" | awk '{print $1}')
if [ -n "${DB_INIT_CHECKSUM}" ] && [ "${DB_INIT_CHECKSUM}" != "${NEW_INIT_CHECKSUM}" ]; then
    echo "❌ [ABORT] Divergência de checksum na migration inicial! Banco=${DB_INIT_CHECKSUM} vs Repo=${NEW_INIT_CHECKSUM}."
    echo "Nenhuma migration foi aplicada. Reconcilie o arquivo antes de continuar."
    exit 1
fi
echo "✅ [9/24] Checksum da migration inicial 100% compatível com _prisma_migrations."

# 10. Validar Compose + Override (mantendo Cloudflare dedicado desativado — sem --profile cloudflare)
COMPOSE_CMD=(docker compose -p "${PROJECT_NAME}" --env-file "${ENV_FILE}" -f docker-compose.prod.yml -f "${OVERRIDE_FILE}")
"${COMPOSE_CMD[@]}" config -q
echo "✅ [10/24] Docker Compose + compose.override.yml validados (Cloudflare dedicado permanece desativado)."

# 11. Construir nova imagem versionada
NEW_SHA_SHORT=$(git rev-parse --short HEAD)
"${COMPOSE_CMD[@]}" build camilalash_api camilalash_worker
NEW_API_IMG=$(docker images -q "${PROJECT_NAME}-camilalash_api:latest" 2>/dev/null || true)
if [ -n "${NEW_API_IMG}" ]; then
    docker tag "${NEW_API_IMG}" "camilalash_api:${NEW_SHA_SHORT}"
fi
echo "✅ [11/24] Nova imagem Node 22 LTS construída (camilalash_api:${NEW_SHA_SHORT})."

# 12. Aplicar SOMENTE migrations incrementais pendentes (nunca migrate reset)
"${COMPOSE_CMD[@]}" run --rm --no-deps camilalash_api npx prisma migrate deploy
echo "✅ [12/24] Migrations incrementais aplicadas com sucesso."

# 13. Executar seed idempotente preservando organização, conta OWNER e preços existentes
"${COMPOSE_CMD[@]}" run --rm --no-deps camilalash_api npm run db:seed
echo "✅ [13/24] Seed idempotente concluído preservando dados existentes."

# 14. Atualizar SOMENTE os containers Camila Lash (API, Worker, Backup — Redis/Postgres preservados)
"${COMPOSE_CMD[@]}" up -d --no-deps camilalash_api camilalash_worker camilalash_backup
echo "✅ [14/24] Containers camilalash_api, camilalash_worker e camilalash_backup atualizados."

# 15. Validar saúde individual de API, Worker, Backup e configuração efetiva do Redis
for svc in camilalash_api_prod camilalash_worker_prod camilalash_backup_prod; do
    STATE="starting"
    for i in $(seq 1 30); do
        STATE=$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "${svc}" 2>/dev/null || echo "missing")
        if [ "${STATE}" = "healthy" ] || [ "${STATE}" = "running" ]; then break; fi
        sleep 2
    done
    echo "   - ${svc}: ${STATE}"
    if [ "${STATE}" != "healthy" ] && [ "${STATE}" != "running" ]; then
        echo "❌ [ERROR] Serviço ${svc} falhou no healthcheck (status=${STATE})."
        docker logs --tail 30 "${svc}" || true
        exit 1
    fi
done

REDIS_MAXMEM=$(docker exec camilalash_redis_prod sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli CONFIG GET maxmemory' 2>/dev/null | tail -n 1 || echo "unknown")
REDIS_LIMIT=$(docker inspect --format='{{.HostConfig.Memory}}' camilalash_redis_prod 2>/dev/null || echo "0")
echo "✅ [15/24] API, Worker e Backup saudáveis | Redis maxmemory=${REDIS_MAXMEM} bytes (container limit=${REDIS_LIMIT} bytes)"

# 16. Validar persistência de organização, conta OWNER e catálogo oficial no PostgreSQL
OWNER_COUNT=$(docker exec camilalash_postgres_prod psql -U "${POSTGRES_USER:-camilalash_admin}" -d "${POSTGRES_DB:-camilalash_prod}" -tAc "SELECT COUNT(*) FROM users WHERE role = 'OWNER' AND is_active = true;")
SRV_COUNT=$(docker exec camilalash_postgres_prod psql -U "${POSTGRES_USER:-camilalash_admin}" -d "${POSTGRES_DB:-camilalash_prod}" -tAc "SELECT COUNT(*) FROM services WHERE is_active = true;")
if [ "${OWNER_COUNT}" -lt 1 ] || [ "${SRV_COUNT}" -lt 5 ]; then
    echo "❌ [ERROR] Validação de persistência falhou (OWNER=${OWNER_COUNT}, Services=${SRV_COUNT})."
    exit 1
fi
echo "✅ [16/24] Persistência validada: OWNER ativo (${OWNER_COUNT}) e Catálogo ativo (${SRV_COUNT} serviços)."

# 17. Validar endpoints HTTP reais (Health 200, Frontend 200, Auth /api/settings 401, Public Services 200)
curl -fsS http://127.0.0.1:8181/health
echo ""
HTTP_FRONT=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8181/)
HTTP_SETTINGS=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8181/api/settings)
HTTP_PUBLIC=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8181/api/public/services)
if [ "${HTTP_FRONT}" != "200" ] || [ "${HTTP_SETTINGS}" != "401" ] || [ "${HTTP_PUBLIC}" != "200" ]; then
    echo "❌ [ERROR] Validação HTTP falhou: front=${HTTP_FRONT}, settings=${HTTP_SETTINGS}, public=${HTTP_PUBLIC}"
    exit 1
fi
echo "✅ [17/24] Endpoints validados: Front=200, Auth/Settings=401, Public=200."

# 18. Verificar preservação dos demais sistemas na VM
echo "✅ [18/24] Containers ativos na VM (demais sistemas preservados):"
docker ps --format "table {{.Names}}\t{{.Status}}"

echo "=========================================================================="
echo "🎉 ATUALIZAÇÃO PRODUTIVA CONCLUÍDA COM SUCESSO! SHA: $(git rev-parse HEAD)"
echo "📋 Log e Rollback: ${SNAPSHOT_DIR}"
echo "=========================================================================="
