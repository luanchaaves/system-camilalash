# BEAUTY STUDIO OS 2.0 — PLAYBOOK OPERACIONAL DE DEPLOY EM PRODUÇÃO
## Camila Rodrigues Beauty Studio
**Domínio Oficial:** `https://camilalash.luanchaves.com.br`  
**VM Proxmox:** `camilalash-prod` (4 vCPU, 8 GB RAM, 80 GB SSD)  
**Ambiente:** Produção Direta  

---

## 1. RESUMO EXECUTIVO DA ARQUITETURA DE PRODUÇÃO

O sistema **Camila Rodrigues Beauty Studio 2.0 (Beauty Studio OS)** é executado em uma máquina virtual dedicada e isolada no Proxmox VE, orquestrada integralmente via Docker Compose.

```
                                  [ INTERNET ]
                                       │
                      (HTTPS / camilalash.luanchaves.com.br)
                                       ▼
                         [ CLOUDFLARE ZERO TRUST EDGE ]
                          (WAF, DDoS, Auto-SSL/TLS)
                                       │
                         [ CLOUDFLARE TUNNEL (Encrypted) ]
                                       ▼
┌───────────────────────── VM: camilalash-prod ─────────────────────────┐
│                                                                       │
│  [ camilalash_cloudflared_prod ]                                      │
│                │                                                      │
│                ▼ (Docker Bridge Network)                              │
│  [ camilalash_api_prod ] ◄── (Port 80)                                │
│       ├── Express 5 REST API                                          │
│       ├── Vite React 18 SPA (Static Distribution)                     │
│       └── Node.js 20 LTS Multi-Stage Container                        │
│                │                                                      │
│       ┌────────┴────────────────────────┬──────────────────────┐      │
│       ▼                                 ▼                      ▼      │
│  [ camilalash_postgres_prod ]     [ camilalash_redis_prod ]    [ camilalash_worker_prod ]
│  - PostgreSQL 16 Alpine           - Redis 7 Alpine             - BullMQ Worker Engine
│  - Persistent Volume              - Auth/Appendonly            - Background Jobs
│  - 30-Day Backup Rotation                                             │
└───────────────────────────────────────────────────────────────────────┘
```

---

## 2. ETAPAS DE IMPLANTAÇÃO PASSO A PASSO

### ETAPA 1 — Provisionamento da VM no Proxmox (Host Shell)

1. Conecte-se ao terminal do Proxmox VE via SSH ou Web Console.
2. Execute o provisionamento automatizado:

```bash
# Baixar ou criar a VM 200 com Ubuntu 24.04 LTS (4 vCPU, 8GB RAM, 80GB Disco)
qm create 200 --name "camilalash-prod" --memory 8192 --cores 4 --cpu host \
    --net0 virtio,bridge=vmbr0 \
    --scsihw virtio-scsi-pci \
    --ostype l26 --agent enabled=1 --onboot 1

# Importar imagem Cloud-Init (caso utilize o script automatizado)
# Ou utilizar template Ubuntu 24.04 padrão no storage local-lvm / local-zfs
qm set 200 --scsi0 local-lvm:0,import-from=/tmp/noble-server-cloudimg-amd64.img,discard=on,ssd=1
qm disk resize 200 scsi0 80G
qm set 200 --ide2 local-lvm:cloudinit
qm set 200 --boot order=scsi0
qm set 200 --ipconfig0 ip=dhcp
qm set 200 --ciuser sysadmin
qm set 200 --cipassword 'SUA_SENHA_FORTE_AQUI'
qm start 200
```

---

### ETAPA 2 — Preparação da VM e Instalação do Docker (Dentro da VM)

Conecte-se via SSH na VM `ssh sysadmin@<IP_DA_VM>`:

```bash
# 1. Atualização do Sistema Operacional
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git htop ufw fail2ban ca-certificates gnupg

# 2. Firewall Local UFW (Apenas SSH; Cloudflare gerencia tráfego web)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw --force enable

# 3. Instalação Oficial do Docker & Docker Compose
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

# Aplica permissões de grupo
newgrp docker
```

---

### ETAPA 3 — Clonagem e Configuração do Repositório

```bash
# 1. Clonar repositório no diretório oficial /opt/camilalash
sudo mkdir -p /opt/camilalash
sudo chown -R $USER:$USER /opt/camilalash
git clone https://github.com/luanchaaves/system-camilalash.git /opt/camilalash
cd /opt/camilalash
git checkout feature/beauty-studio-v2

# 2. Criar e configurar arquivo de variáveis de ambiente de produção
cp .env.example .env.prod
nano .env.prod
```

Exemplo do `.env.prod`:
```env
# Banco de Dados
POSTGRES_DB=camilalash_prod
POSTGRES_USER=camilalash_admin
POSTGRES_PASSWORD=gere_uma_senha_muito_forte_aqui_2026

# Redis
REDIS_PASSWORD=gere_outra_senha_forte_para_redis_2026

# Segurança & Autenticação
JWT_SECRET=chave_secreta_jwt_longa_e_aleatoria_com_mais_de_32_caracteres_prod
JWT_REFRESH_SECRET=chave_secreta_refresh_longa_e_aleatoria_com_mais_de_32_caracteres_prod

# Cloudflare Tunnel
CLOUDFLARE_TUNNEL_TOKEN=seu_token_do_cloudflare_tunnel_aqui

# Domínio & CORS
CORS_ORIGIN=https://camilalash.luanchaves.com.br
TIMEZONE=America/Sao_Paulo
PORT=8181
NODE_ENV=production
```

---

### ETAPA 4 — Migrações do Banco de Dados & Bootstrap Administrativo

```bash
# 1. Subir banco de dados e Redis primeiro
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d camilalash_postgres camilalash_redis

# 2. Executar as migrações Prisma em produção
docker compose --env-file .env.prod -f docker-compose.prod.yml run --rm camilalash_api npx prisma migrate deploy

# 3. Criar o Usuário Administrador Principal (CLI Seguro)
docker compose --env-file .env.prod -f docker-compose.prod.yml run --rm camilalash_api npm run admin:create
```

*Siga as instruções interativas para informar o e-mail, nome e senha do Owner.*

---

### ETAPA 5 — Inicialização da Stack Completa de Produção

```bash
# Iniciar todos os serviços (API, Worker, Redis, Postgres, Cloudflare Tunnel e Backup)
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build

# Verificar logs e status dos containers
docker compose --env-file .env.prod -f docker-compose.prod.yml ps
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f camilalash_api
```

---

## 3. PROCEDIMENTOS DE BACKUP E RESTAURAÇÃO (RETENÇÃO DE 30 DIAS)

### Backup Automatizado Diário
O serviço `camilalash_backup_prod` executa backups diários automaticamente com retenção de 30 dias na pasta `/opt/camilalash/backups/prod`.

### Executar Backup Manual Imediato
```bash
bash /opt/camilalash/infrastructure/backup/backup.sh
```

### Restaurar Backup em Caso de Desastre
```bash
bash /opt/camilalash/infrastructure/backup/restore.sh /var/backups/camilalash/camilalash_backup_YYYYMMDD_HHMMSS.sql.gz camilalash_prod
```

---

## 4. CHECKLIST DE VALIDAÇÃO OPERACIONAL EM PRODUÇÃO

- [ ] `https://camilalash.luanchaves.com.br/health` retorna `{"status":"healthy","database":"connected (PostgreSQL)"}`.
- [ ] Login do Administrador (Owner) funciona com JWT rotation (Access Token 15 min, Refresh Token 7 dias).
- [ ] Módulo **Agenda** carrega procedimentos reais e permite novo agendamento com validação de conflito de horário.
- [ ] Módulo **Clientes** permite listagem, busca, criação e edição com persistência no PostgreSQL.
- [ ] Módulo **Financeiro** registra entradas e saídas sem duplicação ou divergência de saldos.
- [ ] Módulo **Prontuário (Lash Chart)** permite registro de mapping e ficha de anamnese.
- [ ] Módulo **Estoque** registra produtos e movimentações com alerta de estoque mínimo.
- [ ] Portal de **Agendamento Público** permite reserva de horários para clientes externos.
- [ ] Reinicialização dos containers (`docker compose restart`) mantém 100% dos dados persistidos.
