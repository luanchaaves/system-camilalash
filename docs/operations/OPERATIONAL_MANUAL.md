# MANUAL OPERACIONAL — CAMILA RODRIGUES BEAUTY STUDIO 2.0
## Guia de Uso da Plataforma para Gestão do Studio e Atendimento Lash

---

### 1. Visão Geral dos Módulos

O sistema **Beauty Studio OS 2.0** foi projetado especificamente para as necessidades operacionais de Lash Designers de alto nível, integrando atendimento técnico, visagismo, controle financeiro estrito e automações.

```
├── 📅 Agenda & Atendimentos     -> Grade com bloqueio de conflitos e cálculo de sinal
├── 👥 Clientes & Visagismo      -> CRM 360, histórico de fotos e métricas de LTV
├── 📋 Ficha Lash & Anamnese     -> Ficha técnica ocular (Curvaturas, Espessuras, Lotes)
├── ✨ Serviços & Procedimentos   -> Gestão dos 5 procedimentos oficiais e adicionais
├── 📦 Estoque & Insumos        -> Baixa por atendimento, validade e lotes de colas
├── 🧮 Engenharia de Preços      -> Calculadora de custo de cabine e margem líquida
├── 👑 Clube VIP & Fidelidade    -> Acúmulo de pontos e resgates de mimos
├── 🎓 Lash Academy & Cursos     -> Gestão de turmas presenciais e certificados
├── 💰 Financeiro & DRE          -> DRE Gerencial, entradas/saídas e zero duplicação
└── 🌐 Portal /agendar           -> Agendamento online público para as clientes
```

---

### 2. Fluxo Operacional de Atendimento (Passo a Passo)

```mermaid
sequenceDiagram
    autonumber
    actor Cliente as Cliente Online
    actor Camila as Lash Designer (Camila)
    participant Sistema as Beauty Studio OS
    participant Financeiro as Motor Financeiro

    Cliente->>Sistema: Acessa /agendar e escolhe serviço (Ex: Jade R$135)
    Cliente->>Sistema: Escolhe data/horário e confirma contato
    Sistema->>Camila: Notifica novo agendamento na Agenda
    Camila->>Sistema: Registra pagamento de sinal (Ex: R$50)
    Sistema->>Financeiro: Lança R$50 como RECEITA (Sinal)
    Camila->>Sistema: Preenche Ficha de Anamnese & Mapping (Curvatura D, 0.07, 8-12mm)
    Camila->>Sistema: Conclui o Atendimento
    Sistema->>Financeiro: Lança apenas a diferença de R$85 (Zero duplicação!)
    Sistema->>Sistema: Debita insumos utilizados do Estoque
    Sistema->>Sistema: Credita 135 pontos no Clube VIP da Cliente
```

---

### 3. Regras de Negócio e Integridade Financeira

1. **Anti-Duplicação de Receita**:
   - Se a cliente pagar 100% adiantado no agendamento, o encerramento do atendimento **NÃO cria nenhum novo lançamento financeiro**.
   - Se a cliente pagar um sinal parcial (ex: 30%), o encerramento cria um lançamento complementar com exatidão no centavo.
2. **Exclusão e Edição de Lançamentos**:
   - Disponível na tela de Financeiro, permitindo correções com registro em trilha de auditoria (`AuditLog`).
3. **Persistência Imutável**:
   - O banco de dados PostgreSQL mantém os dados salvos de forma permanente em disco (`/var/lib/postgresql/data`), impedindo qualquer perda de dados ao reiniciar ou desligar o servidor Proxmox.
