# RUNBOOK DE IMPLANTAÇÃO, OPERAÇÃO E DISASTER RECOVERY
## Camila Rodrigues Beauty Studio 2.0 (Beauty Studio OS)

---

### 1. Visão Geral da Arquitetura de Produção

A plataforma Camila Rodrigues Beauty Studio 2.0 foi arquitetada para execução em infraestrutura privada (Proxmox VE) com isolamento estrito, persistência relacional ACID em PostgreSQL 16, processamento assíncrono em Redis 7 + BullMQ, e publicação segura via Cloudflare Zero Trust Tunnel sem exposição de portas no gateway residencial/empresarial.

```mermaid
graph TD
    Client["Cliente / Lash Designer (Browser / PWA)"] -->|HTTPS TLS 1.3| CF["Cloudflare Edge WAF & CDN"]
    CF -->|Zero Trust Tunnel| CFTunnel["cloudflared (Container)"]
    CFTunnel -->|HTTP Port 80| API["Express API + Vite SPA (camilalash_api)"]
    API -->|Prisma ORM (Connection Pool)| PG[("PostgreSQL 16 (camilalash_postgres)")]
    API -->|Filas e Jobs| REDIS[("Redis 7 (camilalash_redis)")]
    WORKER["BullMQ Worker (camilalash_worker)"] -->|Processa Lembretes / WhatsApp| REDIS
    WORKER --> PG
    BACKUP["Backup Automatizado (camilalash_backup)"] -->|pg_dump diário| PG
```

---

### 2. Procedimento de Primeiro Deploy (Produção)

#### Pré-requisitos na VM Proxmox:
- Docker Engine 26+ e Docker Compose plugin instalados.
- Usuário configurado no grupo `docker`.
- Clone do repositório em `/opt/camilalash`.

#### Passos de Execução:
```bash
# 1. Navegar ao diretório do projeto
cd /opt/camilalash
git checkout feature/beauty-studio-v2

# 2. Configurar arquivo de variáveis de ambiente
cp .env.example .env
# Preencher POSTGRES_PASSWORD, REDIS_PASSWORD, JWT_SECRET e CLOUDFLARE_TUNNEL_TOKEN

# 3. Gerar artefatos e migrations
docker compose -f docker-compose.prod.yml run --rm camilalash_api npx prisma migrate deploy
docker compose -f docker-compose.prod.yml run --rm camilalash_api npx prisma db seed

# 4. Inicializar toda a stack em background
docker compose -f docker-compose.prod.yml up -d

# 5. Verificar saúde dos containers
docker compose -f docker-compose.prod.yml ps
```

---

### 3. Procedimento de Backup e Rotação

- **Agendamento**: Execução automática diária às 00:00 (via container `camilalash_backup_prod`).
- **Política de Retenção**: 14 dias diários, 4 semanas, 6 meses.
- **Localização dos arquivos**: `/var/backups/camilalash/` ou `./backups/prod/` no host.

#### Execução de Backup Manual:
```bash
bash infrastructure/backup/backup.sh
```

---

### 4. Procedimento de Disaster Recovery (Restauração)

Em caso de falha de hardware, corrupção ou necessidade de restauração:

```bash
# 1. Parar a API para evitar escrita concorrente
docker compose -f docker-compose.prod.yml stop camilalash_api camilalash_worker

# 2. Restaurar o banco a partir do arquivo snapshot
bash infrastructure/backup/restore.sh /var/backups/camilalash/camilalash_backup_YYYYMMDD_HHMMSS.sql.gz camilalash_prod

# 3. Reiniciar a aplicação
docker compose -f docker-compose.prod.yml start camilalash_api camilalash_worker

# 4. Validar integridade
curl -I https://camilalash.luanchaves.com.br/health
```

---

### 5. Monitoramento & Healthchecks

| Serviço | URL / Endpoint | Critério de Sucesso |
|---|---|---|
| **API Principal** | `http://localhost:8181/health` | HTTP 200 `{"status":"ok","db":"connected"}` |
| **PostgreSQL** | `pg_isready -U camilalash_admin` | Retorno code 0 |
| **Redis** | `redis-cli ping` | Retorno `PONG` |
| **PWA Frontend** | `https://camilalash.luanchaves.com.br` | HTTP 200 & DOM render |
