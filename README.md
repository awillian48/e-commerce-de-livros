# Livraria Alexandria — E-Commerce de Livros Clássicos (LES 2026)

Sistema web completo de e-commerce de livros desenvolvido para a disciplina de **Laboratório de Engenharia de Software (LES 2026 — FATEC)** por **Anderson Barros**.

- **Aplicação em produção (Render):** https://e-commerce-de-livros.onrender.com
- **Repositório oficial (GitHub):** https://github.com/awillian48/e-commerce-de-livros

---

## 1. Versões das Ferramentas e Stack Tecnológica

| Camada | Tecnologia | Versão Testada |
|---|---|---|
| Runtime Backend | Node.js (ES Modules) | **v20.20.2 LTS** (compatível com `>= 18.x`) |
| Gerenciador de Pacotes | npm | **v10.8+** |
| Framework Backend | Express | **v4.22.2** |
| Frontend | HTML5, CSS3, JavaScript ES6+ | Nativo (Chrome 130+ / Edge / Firefox) |
| Gráfico Analítico (BI) | Chart.js | **v4.x** (via CDN) |
| Banco de Dados | PostgreSQL (Supabase) + LocalStore JSON resiliente | **PostgreSQL 16** / `@supabase/supabase-js` **v2.109.0** / `pg` **v8.23.0** |
| IA Generativa | Google Gemini REST API (`gemini-flash-lite-latest`) + Camada Neural RLHF local | API v1beta |
| Testes Automatizados E2E | Cypress | **v15.21.1** |
| Deploy Contínuo | Render (Web Service Node.js) | Branch `main` |

---

## 2. Pré-Requisitos

Antes de iniciar, verifique se o **Node.js (v18+ ou v20 LTS)** e o **npm** estão instalados:

```bash
node -v
npm -v
```

*(Opcional)* Para utilizar banco PostgreSQL/Supabase externo, tenha uma instância PostgreSQL 16 ou projeto gratuito no [Supabase](https://supabase.com) e uma chave gratuita da API Google Gemini gerada em [Google AI Studio](https://aistudio.google.com/apikey).

---

## 3. Passo a Passo para Subir o Ambiente de Desenvolvimento (Ordem Exata)

### Passo 1 — Obter o código e instalar dependências

```bash
git clone https://github.com/awillian48/e-commerce-de-livros.git
cd e-commerce-de-livros
npm install
```

*(Caso tenha recebido o código compactado `.zip`, extraia a pasta, abra o terminal dentro dela e rode `npm install`.)*

### Passo 2 — Configurar variáveis de ambiente (`.env`)

1. Copie o arquivo de modelo `.env.example` para `.env`:
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item .env.example .env
     ```
   - **Linux / macOS:**
     ```bash
     cp .env.example .env
     ```
2. Abra o arquivo `.env` e informe suas credenciais:
   - `PORT=3000`
   - `GEMINI_API_KEY=<sua_chave_google_gemini>` *(também pode ser configurada em tempo real pela tela `/admin/ia.html`)*
   - `SUPABASE_URL` e `SUPABASE_KEY` *(opcionais — se deixados em branco, a aplicação utiliza automaticamente a persistência resiliente local em `src/data/localStore.json` e `src/data/clientes.json` já populada com todos os dados da apresentação).*

> **Segurança:** nunca versionar o arquivo `.env` com credenciais reais. O código-fonte não contém chaves embutidas.

### Passo 3 — Criar e popular o banco de dados

#### Opção A — PostgreSQL / Supabase (Scripts SQL oficiais)
Execute os scripts na pasta `supabase/` nesta ordem exata no SQL Editor do Supabase ou via `psql`:

1. **Criação das tabelas, chaves, constraints e índices:**
   ```bash
   psql "$DATABASE_URL" -f supabase/schema_completo.sql
   ```
2. **Carga de dados da apresentação** (6 clientes, 12 livros, estoque, cupons promocionais/troca e 60 pedidos incluindo o período **10/11/2025 a 15/03/2026**):
   ```bash
   psql "$DATABASE_URL" -f supabase/carga_dados_apresentacao.sql
   ```

#### Opção B — Modo Local Resiliente (Zero Configuração)
Os arquivos `src/data/localStore.json` e `src/data/clientes.json` já vêm pré-carregados com a mesma massa de dados oficial (6 clientes, 12 obras, cupons, 60 pedidos distribuídos de `10/11/2025` a `11/2026` e 26 feedbacks RLHF). Para restaurar a base limpa a qualquer momento com o servidor ligado:

```bash
curl -X DELETE http://localhost:3000/api/checkout/limpeza-testes
```

### Passo 4 — Iniciar a aplicação

```bash
npm start
```

A aplicação ficará disponível em:
- **Vitrine (Perfil Cliente):** `http://localhost:3000/index.html`
- **Cadastro de Cliente:** `http://localhost:3000/cliente-cadastro.html`
- **Meus Pedidos & Trocas (Cliente):** `http://localhost:3000/cliente-pedidos.html`
- **Chatbot IA Generativa (Cliente):** `http://localhost:3000/chatbot.html`
- **Hub Administrativo (Admin):** `http://localhost:3000/admin/index.html`
- **Gestão de Pedidos (Admin):** `http://localhost:3000/admin/pedidos.html`
- **Gestão de Trocas & Emissão de Cupom (Admin):** `http://localhost:3000/admin/trocas.html`
- **Gráfico de Análise BI (Admin):** `http://localhost:3000/admin/analise.html`
- **Configuração de IA & Fine-Tuning (Admin):** `http://localhost:3000/admin/ia.html`

---

## 4. Execução dos Testes Automatizados

Com o servidor local rodando (`npm start` em um terminal), execute em outro terminal:

### Testes E2E com Cypress (navegador visível)
```bash
# Interface interativa do Cypress (permite selecionar cada spec)
npm run cypress:open

# Execução direta com navegador visível apontando para localhost:3000
npx cypress run --headed --spec cypress/e2e/crud_cliente.cy.js --config baseUrl=http://localhost:3000
npx cypress run --headed --spec cypress/e2e/criacao_pedido.cy.js --config baseUrl=http://localhost:3000
npx cypress run --headed --spec cypress/e2e/atividade1_ciclo_venda_troca.cy.js --config baseUrl=http://localhost:3000
npx cypress run --headed --spec cypress/e2e/atividade2_grafico_analise.cy.js --config baseUrl=http://localhost:3000
npx cypress run --headed --spec cypress/e2e/atividade3_chatbot_ia.cy.js --config baseUrl=http://localhost:3000
```

### Testes E2E em modo headless (terminal)
```bash
npm run test:atividade1:local
npm run test:atividade2:local
npm run test:atividade3:local
```

### Suíte de Guardrails Severos do Chatbot IA (50 cenários adversariais)
```bash
node scripts/testar_guardrails_48_cenarios.mjs
```

---

## 5. Instruções de Deploy em Produção (Render)

1. Crie uma conta em [render.com](https://render.com) e clique em **New -> Web Service**.
2. Conecte o repositório GitHub `awillian48/e-commerce-de-livros` (branch `main`).
3. Configure os parâmetros do serviço:
   - **Environment:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Em **Environment -> Environment Variables**, cadastre as chaves reais (sem commitá-las no Git):
   - `NODE_ENV` = `production`
   - `GEMINI_API_KEY` = `<sua_chave_google_gemini>`
   - *(Opcional)* `SUPABASE_URL` e `SUPABASE_KEY`
5. Clique em **Create Web Service**. A cada novo push na branch `main`, o Render reconstrói e publica automaticamente.

---

## 6. Estrutura de Diretórios do Projeto

```text
ecommerce-livros/
├── server.js                              # Ponto de entrada HTTP (Express)
├── package.json                           # Dependências e scripts npm / Cypress
├── .env.example                           # Modelo de variáveis de ambiente (sem segredos)
├── README.md                              # Instruções completas de ambiente, banco e deploy
├── cypress.config.js                      # Configuração do Cypress E2E
├── src/
│   ├── app.js                             # Registro de middlewares, estáticos e rotas REST
│   ├── domain/
│   │   └── regrasPedido.js                # Regras puras (frete, RN0023-RN0025, RN0033-RN0036)
│   ├── services/
│   │   └── recomendacaoIAService.js       # Integração Google Gemini, RLHF, pesos e guardrails 4 camadas
│   ├── data/
│   │   ├── supabaseClient.js              # Cliente PostgreSQL/Supabase com circuit-breaker
│   │   ├── localStore.js / localStore.json# Persistência local resiliente pré-carregada
│   │   ├── clientes.json                  # Base cadastral dos clientes
│   │   ├── clienteRepository.js           # Repositório de clientes (CDU02)
│   │   ├── livroRepository.js             # Repositório de catálogo e estoque
│   │   ├── pedidoRepository.js            # Repositório transacional de pedidos (CDU03)
│   │   ├── vendaRepository.js             # Repositório de vendas, trocas, cupons e BI
│   │   └── logRepository.js               # Log de auditoria (RNF0012)
│   └── routes/                            # Controllers REST Express (clientes, checkout, pedidos, trocas, analise, chatbot...)
├── public/                                # Frontend completo (HTML5, CSS3, JS ES6+) — Loja Cliente e Admin Control Center
├── supabase/
│   ├── schema_completo.sql                # DDL completo de criação das tabelas PostgreSQL
│   └── carga_dados_apresentacao.sql       # DML completo de carga (clientes, livros, cupons e pedidos 10/11/2025..11/2026)
├── cypress/e2e/                           # Suítes E2E automatizadas (CRUD, Pedidos, Atividades 1, 2 e 3)
└── scripts/
    └── testar_guardrails_48_cenarios.mjs  # Suíte de validação de 50 cenários de guardrails e IA
```
