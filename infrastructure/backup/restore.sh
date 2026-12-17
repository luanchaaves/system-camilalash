#!/usr/bin/env bash
# ========================================================================
# BEAUTY STUDIO OS 2.0 — SCRIPT DE RESTAURAÇÃO DE DISASTER RECOVERY
# Suporte a verificação SHA-256, gzip -t, ON_ERROR_STOP=1 e modo --yes
# ========================================================================

set -euo pipefail

FORCE=false
ARGS=()
for arg in "$@"; do
    if [ "$arg" = "--yes" ] || [ "$arg" = "-y" ]; then
        FORCE=true
    else
        ARGS+=("$arg")
    fi
done

if [ "${#ARGS[@]}" -lt 1 ]; then
    echo "Uso: $0 /caminho/do/backup.sql.gz [NOME_DO_BANCO] [--yes]"
    exit 1
fi

BACKUP_FILE="${ARGS[0]}"
TARGET_DB="${ARGS[1]:-${POSTGRES_DB:-camilalash_prod}}"
CONTAINER="${POSTGRES_CONTAINER:-camilalash_postgres_prod}"
DB_USER="${POSTGRES_USER:-camilalash_admin}"

if [ ! -f "$BACKUP_FILE" ]; then
    echo "[ERRO] Arquivo de backup não encontrado: $BACKUP_FILE"
    exit 1
fi

# 1. Verificação de integridade antes da restauração
gzip -t "$BACKUP_FILE"
if [ -f "${BACKUP_FILE}.sha256" ]; then
    sha256sum -c "${BACKUP_FILE}.sha256"
    echo "[INFO] Checksum SHA-256 validado com sucesso."
fi

if [ "$FORCE" != "true" ]; then
    echo "[ATENÇÃO] Você está prestes a restaurar o banco '$TARGET_DB' a partir de '$BACKUP_FILE'."
    read -r -p "Deseja continuar? (s/N): " confirm
    if [ "$confirm" != "s" ] && [ "$confirm" != "S" ]; then
        echo "Operação cancelada pelo usuário."
        exit 0
    fi
fi

echo "[INFO] Restaurando base de dados '${TARGET_DB}' no container '${CONTAINER}'..."
gunzip -c "$BACKUP_FILE" | docker exec -i "${CONTAINER}" psql -v ON_ERROR_STOP=1 -U "${DB_USER}" -d "${TARGET_DB}"

echo "[SUCCESS] Restauração concluída e validada com ON_ERROR_STOP=1!"
