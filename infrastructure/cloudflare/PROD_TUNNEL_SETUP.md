# CLOUDFLARE ZERO TRUST TUNNEL — GUIA DE PRODUÇÃO
## Domínio Oficial: `https://camilalash.luanchaves.com.br`
## Nome do Túnel: `camilalash-prod-tunnel`

---

### 1. Visão Geral da Arquitetura de Rede

O Cloudflare Tunnel estabelece uma conexão de saída segura criptografada TLS diretamente do container Docker na VM do Proxmox para a borda da Cloudflare.

- **Nenhuma porta de entrada (Inbound 80/443) é aberta no seu roteador/firewall.**
- **Proteção nativa contra DDoS, WAF de borda e certificado SSL/TLS gerenciado automaticamente.**
- O tráfego para `https://camilalash.luanchaves.com.br` é roteado internamente na rede Docker para `http://camilalash_api:80`.

---

### 2. Configuração do Túnel no Painel Cloudflare Zero Trust

1. Acesse o **Cloudflare Zero Trust Dashboard**: [https://one.dash.cloudflare.com/](https://one.dash.cloudflare.com/)
2. Vá em **Networks** > **Tunnels** > Clique em **Add a tunnel**.
3. Selecione o tipo de túnel: **Cloudflared**.
4. Defina o nome do túnel: `camilalash-prod-tunnel`.
5. Clique em **Save tunnel**.

---

### 3. Obtenção do Token de Produção

Na tela de instalação do conector:
1. Em **Choose your environment**, selecione **Docker**.
2. A Cloudflare exibirá um comando contendo `--token eyJh...`.
3. Copie o valor do token após `--token`.
4. Cole esse token na variável `CLOUDFLARE_TUNNEL_TOKEN` no arquivo `/opt/camilalash/.env.prod` da VM.

---

### 4. Configuração do Public Hostname

Na aba **Public Hostnames** do túnel:
- **Subdomain**: `camilalash`
- **Domain**: `luanchaves.com.br`
- **Path**: *(deixe em branco)*
- **Type**: `HTTP`
- **URL**: `camilalash_api:80` (nome do serviço na rede Docker interna)
- **Additional application settings**:
  - **TLS**: `No TLS Verify: Enabled`
  - **HTTP Settings**: `Connect Timeout: 30s`

---

### 5. Validação da Conexão

Após iniciar a stack com `docker compose -f docker-compose.prod.yml up -d`:
1. No painel da Cloudflare, o status do túnel `camilalash-prod-tunnel` ficará **HEALTHY (Verde)**.
2. Acesse no navegador:
   - `https://camilalash.luanchaves.com.br/health` -> Retorna status JSON `{ "status": "healthy", ... }`.
   - `https://camilalash.luanchaves.com.br` -> Carrega o Beauty Studio OS 2.0.
