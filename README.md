# Livraria Alexandria — E-Commerce de Livros (LES 2026)

Projeto desenvolvido por **Anderson Barros** para a disciplina de **Laboratório de Engenharia de Software (LES 2026 — FATEC)**.

- **Aplicação online (Render):** https://e-commerce-de-livros.onrender.com
- **Repositório:** https://github.com/awillian48/e-commerce-de-livros

## 1. Tecnologias e versões

| Camada | Tecnologia | Versão |
|---|---|---|
| Backend | Node.js + Express | Node.js `v20.20.2` (compatível com `>= 18.x`) / Express `4.22.2` |
| Gerenciador de pacotes | npm | `10.8+` |
| Frontend | HTML5, CSS3 e JavaScript | Nativo |
| Gráfico de análise | Chart.js | `4.x` (CDN) |
| Banco de dados | PostgreSQL (Supabase) | PostgreSQL `17` / `@supabase/supabase-js` `2.109.0` / `pg` `8.23.0` |
| IA de recomendação | Google Gemini API | `gemini-flash-lite-latest` (`v1beta`) |
| Testes E2E | Cypress | `15.21.1` |
| Deploy | Render | Web Service Node.js (branch `main`) |

## 2. Pré-requisitos

Verifique se o Node.js (`>= 18`) e o npm estão instalados:

```bash
node -v
npm -v
```

Para usar banco PostgreSQL externo e a API do Gemini, é necessário ter um projeto no Supabase (ou instância PostgreSQL) e uma chave da API Google Gemini (https://aistudio.google.com/apikey).

## 3. Como rodar localmente

### 3.1. Instalar dependências

```bash
git clone https://github.com/awillian48/e-commerce-de-livros.git
cd e-commerce-de-livros
npm install
```

Se recebeu o código em `.zip`, extraia a pasta, abra o terminal dentro dela e rode `npm install`.

### 3.2. Configurar variáveis de ambiente

Copie o arquivo `.env.example` para `.env`:

```powershell
# Windows (PowerShell)
Copy-Item .env.example .env
```

```bash
# Linux / macOS
cp .env.example .env
```

Preencha as variáveis no `.env`:

- `PORT=3000`
- `SUPABASE_URL` e `SUPABASE_KEY` (credenciais do projeto Supabase; se ficarem vazias, o sistema usa os arquivos JSON em `src/data/` como fallback local)
- `GEMINI_API_KEY` (chave da API do Google Gemini; também pode ser informada em `/admin/ia.html`)

Nunca envie o arquivo `.env` com credenciais reais para o repositório.

### 3.3. Criar e popular o banco de dados

Execute os dois scripts da pasta `supabase/` nesta ordem (no SQL Editor do Supabase ou via `psql`):

1. Criação das tabelas, chaves, constraints e índices:
   ```bash
   psql "$DATABASE_URL" -f supabase/schema_completo.sql
   ```
2. Carga inicial de dados da apresentação (6 clientes, 12 livros, estoque, cupons e 60 pedidos, incluindo o período `10/11/2025` a `15/03/2026`):
   ```bash
   psql "$DATABASE_URL" -f supabase/carga_dados_apresentacao.sql
   ```

### 3.4. Iniciar o servidor

```bash
npm start
```

Principais telas em `http://localhost:3000`:

- Loja (vitrine): `http://localhost:3000/index.html`
- Minha Conta (cadastro/edição de cliente): `http://localhost:3000/cliente-cadastro.html`
- Carrinho e Checkout: `http://localhost:3000/carrinho.html` e `http://localhost:3000/checkout.html`
- Meus Pedidos e Trocas: `http://localhost:3000/cliente-pedidos.html`
- Chat de recomendação: `http://localhost:3000/chatbot.html`
- Painel Admin: `http://localhost:3000/admin/index.html`
- Admin — Clientes: `http://localhost:3000/admin/clientes.html`
- Admin — Pedidos: `http://localhost:3000/admin/pedidos.html`
- Admin — Trocas e Cupons: `http://localhost:3000/admin/trocas.html`
- Admin — Gráfico de Análise: `http://localhost:3000/admin/analise.html`
- Admin — Configuração da IA: `http://localhost:3000/admin/ia.html`

## 4. Testes automatizados (Cypress)

Com o servidor ligado (`npm start`), execute em outro terminal:

```bash
# Abrir interface gráfica do Cypress
npm run cypress:open

# Executar as 4 suítes com o navegador visível
npx cypress run --headed --spec cypress/e2e/crud_cliente.cy.js --config baseUrl=http://localhost:3000
npx cypress run --headed --spec cypress/e2e/atividade1_ciclo_venda_troca.cy.js --config baseUrl=http://localhost:3000
npx cypress run --headed --spec cypress/e2e/atividade2_grafico_analise.cy.js --config baseUrl=http://localhost:3000
npx cypress run --headed --spec cypress/e2e/atividade3_chatbot_ia.cy.js --config baseUrl=http://localhost:3000
```

## 5. Deploy (Render — opcional)

Para avaliar ou rodar localmente não é necessário fazer deploy. Caso queira publicar uma nova instância no Render:

1. Em https://render.com, crie um **New -> Web Service** conectado ao repositório na branch `main`.
2. Configure **Build Command:** `npm install` e **Start Command:** `npm start`.
3. Adicione as variáveis de ambiente (`NODE_ENV=production`, `SUPABASE_URL`, `SUPABASE_KEY` e `GEMINI_API_KEY`) no painel do Render e inicie o deploy.

## 6. Estrutura de pastas

```text
ecommerce-livros/
├── server.js                          # Inicialização do servidor HTTP
├── package.json                       # Dependências e scripts
├── .env.example                       # Exemplo de variáveis de ambiente
├── cypress.config.js                  # Configuração do Cypress
├── src/
│   ├── app.js                         # Configuração do Express e rotas
│   ├── domain/
│   │   └── regrasPedido.js            # Cálculo de frete e validação de pagamento/cupons
│   ├── services/
│   │   ├── formatoCliente.js          # Validação e padronização de CPF, telefone, CEP e cartão
│   │   └── recomendacaoIAService.js   # Integração com Google Gemini, feedback e validação de respostas
│   ├── data/                          # Acesso ao Supabase (PostgreSQL) e fallback JSON local
│   └── routes/                        # Rotas REST da API
├── public/                            # Telas HTML, CSS e scripts JS (cliente e admin)
├── supabase/
│   ├── schema_completo.sql            # Script de criação das tabelas
│   └── carga_dados_apresentacao.sql   # Script de carga de dados da apresentação
└── cypress/e2e/                       # 4 suítes de testes E2E
```
