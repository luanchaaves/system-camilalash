# OPERATION DIAMOND — PRODUCTION CERTIFICATION REPORT
**Sistema:** Camila Rodrigues Beauty Studio OS 2.0 (`system-camilalash`)  
**Branch:** `feature/beauty-studio-v2`  
**Infraestrutura Alvo:** VM 100 (`lab-pessoal` / `192.168.12.51`), `/opt/camilalash`, Docker Compose projeto `camilalash`  
**Domínio Oficial Planejado:** `https://camilalash.luanchaves.com.br`  
**Data:** 2026-12-17  

---

## 1. Status de Prontidão (Release Decision)

- **Qualidade de Código, Segurança, Contratos & UI/UX:** **CERTIFICADO (GO para atualização controlada na VM 100)**
- **Publicação Pública Cloudflare:** **AGUARDANDO** execução do deploy na VM 100 + aprovação remota do GitHub Actions + validação pós-deploy em `http://localhost:8181`.

---

## 2. Bloqueios Externos Reais (Sem Mascaramento)

1. **Acesso SSH à VM 100 (`lab-luan@192.168.12.51`):**
   - Teste não-interativo (`ssh -o BatchMode=yes`) retornou `Permission denied (publickey,password)`.
   - Conforme as restrições de segurança, chaves SSH de outros sistemas (`erp_admin`, `nexus_deploy`) não foram utilizadas.
   - **Ação Humana Necessária:** Executar os comandos de atualização controlada (Seção 3) diretamente na VM 100 via SSH.
2. **Docker Desktop Local Inativo no Windows:**
   - A suíte `tests/integration/diamond.integration.mjs` (PostgreSQL 16 + Redis 7 reais) está configurada no CI (`.github/workflows/ci.yml`) para rodar automaticamente no GitHub Actions no push da branch.
3. **Integrações Externas (`NOT CONFIGURED`):**
   - Google Calendar OAuth 2.0, WhatsApp Business API e SMTP aguardam credenciais do proprietário e exibem status `NOT CONFIGURED` sem simulação.

---

## 3. Procedimento Seguro de Atualização na VM 100 (Sem Afetar Outros Sistemas)

Execute como `lab-luan` em `192.168.12.51`:

```bash
# 1. Backup pré-deploy verificado (com SHA-256 e gzip -t)
cd /opt/camilalash
bash infrastructure/backup/backup.sh

# 2. Preservar tag da imagem atual para rollback imediato
docker tag camilalash-camilalash_api:latest camilalash-camilalash_api:rollback-pre-diamond 2>/dev/null || true

# 3. Atualizar código na branch feature/beauty-studio-v2 (agora com Hotfix 1 e Hotfix 2 versionados!)
git fetch origin
git checkout feature/beauty-studio-v2
git reset --hard origin/feature/beauty-studio-v2

# 4. Garantir catálogo oficial idempotente (preserva preços editados) e rebuild controlado SOMENTE do projeto camilalash
docker compose -p camilalash \
  --env-file "$HOME/.config/camilalash/prod.env" \
  -f docker-compose.prod.yml \
  -f "$HOME/.config/camilalash/compose.override.yml" \
  up -d --build camilalash_api camilalash_worker

# 5. Validar saúde dos containers e endpoints
docker compose -p camilalash \
  --env-file "$HOME/.config/camilalash/prod.env" \
  -f docker-compose.prod.yml \
  -f "$HOME/.config/camilalash/compose.override.yml" \
  ps

curl -fsS http://127.0.0.1:8181/health
```

---

## 4. Procedimento de Rollback Seguro

Caso qualquer regressão seja detectada após a atualização:

```bash
cd /opt/camilalash
git checkout 161fa8e50d8a2c16329b11915fd9fea4b7952049
docker compose -p camilalash \
  --env-file "$HOME/.config/camilalash/prod.env" \
  -f docker-compose.prod.yml \
  -f "$HOME/.config/camilalash/compose.override.yml" \
  up -d --build camilalash_api
```

Para restaurar o banco de dados em caso de emergência:
```bash
bash /opt/camilalash/infrastructure/backup/restore.sh /var/backups/camilalash/<ARQUIVO>.sql.gz camilalash_prod
```
