#!/bin/bash
# ========================================================================
# BEAUTY STUDIO OS 2.0 — BACKUP AUTOMATIZADO POSTGRESQL + UPLOAD
# ========================================================================

set -e

BACKUP_DIR="/var/backups/camilalash"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="camilalash_backup_${TIMESTAMP}.sql.gz"
RETENTION_DAYS=30

mkdir -p "${BACKUP_DIR}"

echo "[INFO] [$(date)] Iniciando backup do banco de dados Camila Lash 2.0..."

# Executa pg_dump comprimido via gzip
docker exec -t camilalash_postgres_prod pg_dump -U camilalash_admin camilalash_prod | gzip > "${BACKUP_DIR}/${FILENAME}"

BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${FILENAME}" | cut -f1)
echo "[SUCCESS] [$(date)] Backup concluído com sucesso: ${FILENAME} (${BACKUP_SIZE})"

# Limpeza de backups antigos (> 30 dias de retenção empresarial)
echo "[INFO] [$(date)] Removendo backups com mais de ${RETENTION_DAYS} dias..."
find "${BACKUP_DIR}" -type f -name "camilalash_backup_*.sql.gz" -mtime +${RETENTION_DAYS} -exec rm {} \;

echo "[SUCCESS] [$(date)] Ciclo de backup e rotação finalizado."
