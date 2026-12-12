#!/usr/bin/env bash
# ========================================================================
# PROXMOX VE 8.x — SCRIPT EXECUTÁVEL DE PROVISIONAMENTO DA VM PRODUÇÃO
# VM: vm-camilalash-prod (4 vCPU, 8 GB RAM, 80 GB SSD, Ubuntu 24.04 LTS)
# ========================================================================

set -euo pipefail

VMID="${1:-200}"
VM_NAME="camilalash-prod"
STORAGE="${2:-local-lvm}"
BRIDGE="vmbr0"
CORES=4
RAM_MB=8192
DISK_GB=80
IMG_NAME="noble-server-cloudimg-amd64.img"
UBUNTU_IMG_URL="https://cloud-images.ubuntu.com/noble/current/${IMG_NAME}"

echo "=========================================================================="
echo "👑 BEAUTY STUDIO OS 2.0 — PROXMOX VM PROVISIONER"
echo "VMID: ${VMID} | Hostname: ${VM_NAME} | Storage: ${STORAGE}"
echo "=========================================================================="

# 1. Verificar se a VMID já está em uso
if qm status "${VMID}" &>/dev/null; then
    echo "❌ [ERRO] VMID ${VMID} já existe no cluster Proxmox. Escolha outro VMID."
    echo "Uso: $0 <VMID_LIVRE> <STORAGE_NAME>"
    exit 1
fi

# 2. Download da imagem se necessário
if [ ! -f "/tmp/${IMG_NAME}" ]; then
    echo "⬇️ [1/6] Baixando imagem oficial Ubuntu 24.04 LTS Cloud-Init..."
    wget -q --show-progress -O "/tmp/${IMG_NAME}" "${UBUNTU_IMG_URL}"
else
    echo "✅ [1/6] Imagem base já presente em /tmp/${IMG_NAME}."
fi

# 3. Criação da VM
echo "🏗️ [2/6] Criando máquina virtual VMID ${VMID}..."
qm create "${VMID}" \
    --name "${VM_NAME}" \
    --memory "${RAM_MB}" \
    --cores "${CORES}" \
    --cpu host \
    --net0 "virtio,bridge=${BRIDGE}" \
    --scsihw virtio-scsi-pci \
    --ostype l26 \
    --agent enabled=1 \
    --onboot 1 \
    --startup order=2

# 4. Importação e resize de disco
echo "💾 [3/6] Importando disco raiz e redimensionando para ${DISK_GB}GB..."
qm set "${VMID}" --scsi0 "${STORAGE}:0,import-from=/tmp/${IMG_NAME},discard=on,ssd=1"
qm disk resize "${VMID}" scsi0 "${DISK_GB}G"

# 5. Cloud-Init
echo "⚙️ [4/6] Configurando Cloud-Init e ordem de boot..."
qm set "${VMID}" --ide2 "${STORAGE}:cloudinit"
qm set "${VMID}" --boot order=scsi0
qm set "${VMID}" --ipconfig0 ip=dhcp
qm set "${VMID}" --ciuser sysadmin
qm set "${VMID}" --citype nocloud

echo "=========================================================================="
echo "🎉 VM ${VMID} (${VM_NAME}) CRIADA COM SUCESSO!"
echo "➡️ Configure a senha do usuário sysadmin com:"
echo "   qm set ${VMID} --cipassword 'SUA_SENHA_AQUI'"
echo "➡️ Ou importe sua chave SSH pública com:"
echo "   qm set ${VMID} --sshkeys ~/.ssh/id_rsa.pub"
echo "➡️ Inicie a VM executando:"
echo "   qm start ${VMID}"
echo "=========================================================================="
