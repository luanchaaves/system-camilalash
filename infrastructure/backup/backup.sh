#!/usr/bin/env bash
# ========================================================================
# BEAUTY STUDIO OS 2.0 — BACKUP AUTOMATIZADO POSTGRESQL COM VERIFICAÇÃO
# Retenção: 30 dias | Checksum SHA-256 | Integridade gzip -t | Cron-Safe
# ========================================================================

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/camilalash}"
CONTAINER="${POSTGRES_CONTAINER:-camilalash_postgres_prod}"
DB_USER="${POSTGRES_USER:-camilalash_admin}"
DB_NAME="${POSTGRES_DB:-camilalash_prod}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="camilalash_backup_${TIMESTAMP}.sql.gz"
FILEPATH="${BACKUP_DIR}/${FILENAME}"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[INFO] [$(date -Iseconds)] Iniciando backup consistente de '${DB_NAME}'..."

# Executa pg_dump sem -t (cron-safe) com falha propagada via pipefail
docker exec "${CONTAINER}" pg_dump -U "${DB_USER}" --no-owner --no-acl --clean --if-exists "${DB_NAME}" | gzip -9 > "${FILEPATH}"

# Valida arquivo não vazio e integridade do gzip
if [ ! -s "${FILEPATH}" ]; then
    echo "[ERROR] Arquivo de backup vazio: ${FILEPATH}"
    rm -f "${FILEPATH}"
    exit 1
fi

gzip -t "${FILEPATH}"
sha256sum "${FILEPATH}" > "${FILEPATH}.sha256"

BACKUP_SIZE=$(du -h "${FILEPATH}" | cut -f1)
echo "[SUCCESS] [$(date -Iseconds)] Backup verificado: ${FILENAME} (${BACKUP_SIZE})"

# Rotação com retenção de 30 dias (remove dump e checksum)
find "${BACKUP_DIR}" -type f \( -name "camilalash_backup_*.sql.gz" -o -name "camilalash_backup_*.sql.gz.sha256" \) -mtime "+${RETENTION_DAYS}" -delete
echo "[SUCCESS] [$(date -Iseconds)] Rotação (retenção ${RETENTION_DAYS} dias) concluída."
