# ========================================================================
# PROXMOX VE 8.x — PROVISIONAMENTO AUTOMATIZADO DA VM DE PRODUÇÃO
# VM: vm-camilalash-prod (ID: 200) | Hostname: camilalash-prod
# Sizing: 4 vCPU, 8 GB RAM, 80 GB SSD | SO: Ubuntu Server 24.04 LTS
# ========================================================================

# GUIA PASSO A PASSO PARA EXECUÇÃO NO SHELL DO PROXMOX (NODE HOST)

### 1. Parâmetros da VM Oficial de Produção
- **VMID**: `200` (ou próximo ID livre no seu cluster Proxmox)
- **Nome / Hostname**: `camilalash-prod`
- **vCPU**: `4 Cores` (Type: `host` para máxima performance de virtualização)
- **Memória RAM**: `8192 MB` (8 GB)
- **Disco SSD/NVMe**: `80 GB` (virtio-scsi-pci com discard e ssd emulation)
- **Rede**: `vmbr0` (Bridge com VirtIO NIC)
- **Cloud-Init**: Integrado para configuração inicial automática de usuário, chaves SSH e rede.

---

### 2. Script Proxmox CLI (Executar no Host Proxmox via SSH/Console Web)

Execute os comandos abaixo diretamente no terminal do Proxmox:

```bash
#!/bin/bash
set -e

VMID=200
VM_NAME="camilalash-prod"
STORAGE="local-lvm"  # Substitua pelo seu storage (ex: local-zfs, nvme-pool, local-lvm)
BRIDGE="vmbr0"
CORES=4
RAM_MB=8192
DISK_GB=80
UBUNTU_IMG_URL="https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img"
IMG_NAME="noble-server-cloudimg-amd64.img"

echo "================================================================="
echo "🚀 Provisionando VM de Produção: ${VM_NAME} (ID: ${VMID})"
echo "================================================================="

# 1. Download da imagem oficial Ubuntu 24.04 LTS Cloud-Init se não existir
if [ ! -f "/tmp/${IMG_NAME}" ]; then
    echo "[INFO] Baixando imagem oficial Ubuntu 24.04 LTS Cloud-Init..."
    wget -q --show-progress -O "/tmp/${IMG_NAME}" "${UBUNTU_IMG_URL}"
fi

# 2. Criação da VM básica
echo "[INFO] Criando VM ${VMID}..."
qm create ${VMID} --name "${VM_NAME}" --memory ${RAM_MB} --cores ${CORES} --cpu host \
    --net0 virtio,bridge=${BRIDGE} \
    --scsihw virtio-scsi-pci \
    --ostype l26 \
    --agent enabled=1 \
    --onboot 1 \
    --startup order=2

# 3. Importação do disco cloud-init para o storage selecionado
echo "[INFO] Importando disco raiz para ${STORAGE}..."
qm set ${VMID} --scsi0 ${STORAGE}:0,import-from="/tmp/${IMG_NAME}",discard=on,ssd=1

# 4. Redimensionamento do disco para 80 GB
echo "[INFO] Redimensionando disco raiz para ${DISK_GB}G..."
qm disk resize ${VMID} scsi0 ${DISK_GB}G

# 5. Adição do drive de Cloud-Init
echo "[INFO] Configurando Cloud-Init drive..."
qm set ${VMID} --ide2 ${STORAGE}:cloudinit

# 6. Definição da ordem de boot para o disco SCSI
qm set ${VMID} --boot order=scsi0

# 7. Configuração de Rede Cloud-Init (DHCP com fallback estático)
qm set ${VMID} --ipconfig0 ip=dhcp

# 8. Configuração de usuário e timezone
qm set ${VMID} --ciuser sysadmin
qm set ${VMID} --citype nocloud

echo "================================================================="
echo "✅ VM ${VMID} (${VM_NAME}) criada com sucesso no Proxmox!"
echo "➡️ Defina a senha ou chave SSH do usuário com:"
echo "   qm set ${VMID} --cipassword 'SUA_SENHA_SEGURA'"
echo "   qm set ${VMID} --sshkeys ~/.ssh/id_rsa.pub"
echo "➡️ Inicie a VM com:"
echo "   qm start ${VMID}"
echo "================================================================="
```

---

### 3. Acesso à VM & Instalação do Docker (Executar DENTRO da VM `camilalash-prod`)

Após a inicialização da VM, acesse via SSH:

```bash
ssh sysadmin@<IP_DA_VM>
```

Execute o bootstrap do ambiente Docker:

```bash
# 1. Atualizar repositórios e pacotes base
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git htop ufw fail2ban ca-certificates gnupg

# 2. Configurar Firewall UFW (Acesso SSH protegido, sem portas abertas para internet)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw --force enable

# 3. Instalar Docker Engine & Docker Compose Oficial
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER

# Reautenticar sessão para carregar o grupo docker
newgrp docker
```
