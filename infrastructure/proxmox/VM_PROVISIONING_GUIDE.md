# GUIA DE PROVISIONAMENTO DE INFRAESTRUTURA — PROXMOX VE DEDICADO
## Camila Rodrigues Beauty Studio 2.0 (Beauty Studio OS)

### 1. Dimensionamento da VM Dedicada no Proxmox
- **ID Sugerido da VM**: `200`
- **Nome da VM**: `vm-camilalash-prod`
- **Sistema Operacional**: Ubuntu Server 24.04 LTS (ou Debian 12 Bookworm)
- **vCPU**: 2 Cores dedicados
- **Memória RAM**: 4 GB (Balloning 2GB - 4GB)
- **Disco (Storage)**: 40 GB NVMe / SSD (ext4/ZFS)
- **Rede (Bridge)**: `vmbr0` (DHCP com Reserva de IP estático interno)

---

### 2. Preparação do Sistema Operacional & Hardening

```bash
# 1. Atualização do SO
sudo apt update && sudo apt upgrade -y

# 2. Instalação de utilitários essenciais
sudo apt install -y curl wget git htop ufw fail2ban ca-certificates gnupg

# 3. Hardening de Firewall UFW (Zero Exposição Pública Direta)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow ssh # Porta 22
sudo ufw enable

# 4. Instalação do Docker Engine & Docker Compose
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch="$(dpkg --print-architecture)" signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  "$(. /etc/os-release && echo "$VERSION_CODENAME")" stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
```

---

### 3. Deploy da Aplicação com Docker Compose

```bash
# 1. Clonar repositório
git clone https://github.com/luanchaaves/system-camilalash.git /opt/camilalash
cd /opt/camilalash
git checkout feature/beauty-studio-v2

# 2. Configurar variáveis de ambiente
cp .env.example .env.prod
nano .env.prod # Inserir senhas e credenciais do Cloudflare Tunnel

# 3. Executar migrations e seeds do Prisma
docker compose -f docker-compose.prod.yml run --rm camilalash_api npx prisma migrate deploy
docker compose -f docker-compose.prod.yml run --rm camilalash_api npx prisma db seed

# 4. Iniciar stack em produção
docker compose -f docker-compose.prod.yml up -d
```

---

### 4. Configuração do Cloudflare Zero Trust Tunnel
1. No dashboard da Cloudflare (Zero Trust > Access > Tunnels), crie um novo túnel nomeado `camilalash-production-tunnel`.
2. Copie o `TUNNEL_TOKEN`.
3. Defina a rota pública:
   - **Hostname**: `camilalash.luanchaves.com.br`
   - **Type**: `HTTP`
   - **URL**: `camilalash_api:80` (na rede docker interna)
4. A aplicação estará acessível instantaneamente com certificado TLS automático, proteção WAF e CDN Cloudflare sem necessidade de abrir portas no roteador residencial/empresarial.
