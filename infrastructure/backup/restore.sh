#!/bin/bash
# ========================================================================
# BEAUTY STUDIO OS 2.0 — SCRIPT DE RESTAURAÇÃO DE DISASTRE RECOVERY
# ========================================================================

set -e

if [ -z "$1" ]; then
    echo "Uso: $0 /caminho/do/backup.sql.gz [NOME_DO_BANCO]"
    echo "Exemplo: $0 /var/backups/camilalash/camilalash_backup_20260312.sql.gz camilalash_prod"
    exit 1
fi

BACKUP_FILE="$1"
TARGET_DB="${2:-camilalash_prod}"

if [ ! -f "$BACKUP_FILE" ]; then
    echo "[ERRO] Arquivo de backup não encontrado: $BACKUP_FILE"
    exit 1
fi

echo "[ATENÇÃO] Você está prestes a restaurar o banco '$TARGET_DB' a partir de '$BACKUP_FILE'."
read -p "Deseja continuar? (s/N): " confirm
if [ "$confirm" != "s" ] && [ "$confirm" != "S" ]; then
    echo "Operação cancelada pelo usuário."
    exit 0
fi

echo "[INFO] Descompactando e restaurando base de dados..."
gunzip -c "$BACKUP_FILE" | docker exec -i camilalash_postgres_prod psql -U camilalash_admin -d "$TARGET_DB"

echo "[SUCCESS] Restauração concluída com sucesso!"
