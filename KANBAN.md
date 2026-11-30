# Quadro Ágil & Matriz de Rastreabilidade Kanban (LES 2026)

**Projeto:** E-Commerce de Livros Clássicos (Livraria Alexandria)  
**Disciplina:** Laboratório de Engenharia de Software - FATEC (2º Semestre / 2026)  
**Desenvolvedor:** Anderson Barros  
**Deploy Homologado:** [https://e-commerce-de-livros.onrender.com](https://e-commerce-de-livros.onrender.com)  
**Status Geral:** 100% Concluído (5 de 5 Sprints Finalizadas | 40/40 Testes Cypress E2E Aprovados)

---

## Visão Geral das Sprints

| Sprint / Entrega | Marco | Escopo Principal | Situação | Resultado |
| :--- | :--- | :--- | :--- | :--- |
| **Sprint 1** | 24/08/2026 | Concepção, Arquitetura C4, Design System e Modelagem SQL | **Concluído** | 6 cards finalizados |
| **Sprint 2** | 21/09/2026 | CRUD Completo de Clientes (CDU02), Endereços, Cartões e Senha | **Concluído** | 7 cards finalizados (10/10 Cypress) |
| **Sprint 3** | 05/10/2026 | Criação de Pedido / Vendas (CDU03), Múltiplos Cartões e Cupons | **Concluído** | 9 cards finalizados (8/8 Cypress) |
| **Sprint 4** | 23/10/2026 | Atividade 1 (Trocas e Reversa) + Atividade 2 (Gráfico BI) | **Concluído** | 9 cards finalizados (11/11 + 8/8 Cypress) |
| **Sprint 5** | 30/11/2026 | Atividade 3 (Chatbot IA Generativa, Treinamento Supervisionado e RLHF) | **Concluído** | 9 cards finalizados (3/3 specs / 8 cenários Cypress) |

---

## Quadro Kanban Consolidado (40/40 Tarefas Finalizadas — 100% Done)

### Sprint 1: Arquitetura & Base (Concluído — 6 Cards)
- [x] `#1006` Modelagem C4 e Arquitetura em Camadas Node.js + Express
- [x] `#1007` Modelagem Relacional Supabase PostgreSQL + LocalStore Resiliente
- [x] `#1008` Design System Editorial Livraria Alexandria e Modais Próprios
- [x] `#1009` Vitrine Clássica (12 Obras em 4 Categorias) e Modal de Detalhes
- [x] `#994` Circuit-Breaker e Deploy Contínuo GitHub -> Render
- [x] `#982` Logs de Transações e Rastreabilidade (`RNF0012`)

### Sprint 2: CRUD de Clientes — CDU02 (Concluído — 7 Cards)
- [x] `#1010` Cadastro de Clientes com CPF Único e Base Populada (6 Perfis: `CLI-001` a `CLI-006`)
- [x] `#1011` Endereços de Entrega e Cobrança com 10 Campos Obrigatórios (`RN0023`)
- [x] `#1012` Cartões Homologados (Visa, Master, Elo, Amex) e Preferencial (`RN0024`/`RN0025`)
- [x] `#1013` Validação de Senha Forte (`RNF0031`/`RNF0032`), Hash SHA-256 e Alteração Isolada (`RF0028`)
- [x] `#1030` Inativação Lógica (`RF0023`) e Bloqueio de Exclusão com Transações (`RF0025`)
- [x] `#1031` Consulta com Filtros Isolados e Combinados (`RF0024`)
- [x] `#1032` Suíte Cypress CRUD Cliente (`crud_cliente.cy.js` — 10/10 aprovados)

### Sprint 3: Vendas & Checkout — CDU03 (Concluído — 9 Cards)
- [x] `#1014` Carrinho com Validação Impeditiva de Estoque (`RF0031`, `RF0032`, `RN0031`)
- [x] `#988` Bloqueio Temporário e Expiração no Carrinho (`RN0044`, `RNF0042`, `RNF0045`)
- [x] `#1015` Frete Regional (`RF0034`) + Seleção e Cadastro de Novo Endereço no Perfil (`RF0035`)
- [x] `#1016` Pagamento com Múltiplos Cartões e Mínimo de R$ 10,00 (`RF0036`, `RN0034`)
- [x] `#997` Regras de Cupons: Máximo 1 Promocional (`RN0033`), Exceção < R$ 10 (`RN0035`) e Troco em Cupom (`RN0036`)
- [x] `#987` Revalidação de Estoque no Fechamento (`RN0032`)
- [x] `#989` Validação de Pagamento (`RN0037`/`RN0038`) e Baixa Exclusiva em Aprovadas (`RF0053`)
- [x] `#990` Desbloqueio Intacto em Compras Reprovadas (`RN0028`)
- [x] `#995` Suíte Cypress Criação de Pedido (`criacao_pedido.cy.js` — 8/8 aprovados)

### Sprint 4: Trocas, Reversa & BI — Atividades 1 e 2 (Concluído — 9 Cards)
- [x] `#1017` Fluxo Administrativo de Pedidos: `APROVADA` -> `EM TRANSPORTE` -> `ENTREGUE` (`RF0038`, `RF0039`, `RN0039`, `RN0040`)
- [x] `#991` Solicitação Granular de Troca pelo Cliente (1 Item ou Total) apenas em `ENTREGUE` (`RF0040`, `RN0041`, `RN0043`)
- [x] `#1018` Autorização Administrativa (`TROCA AUTORIZADA`, `RF0041`) e Notificação ao Cliente (`RNF0046`)
- [x] `#993` Confirmação de Recebimento (`TROCADO`), Reentrada no Estoque (`RF0054`) e Cupom de Troca (`RF0044`)
- [x] `#1003` Suíte Cypress Atividade 1 Ponta a Ponta (`atividade1_ciclo_venda_troca.cy.js` — 11/11 aprovados)
- [x] `#1019` BI Analítico com Gráfico de Linhas por Categoria em R$ (`RF0055`, `RNF0043`, Chart.js, 52 vendas)
- [x] `#1004` Filtro Dinâmico de Período e Contabilização Exclusiva de Pedidos `ENTREGUE`
- [x] `#1005` Controle de Acesso Administrativo (`HTTP 403` para não-admin) e SLA < 1s (`RNF0011`)
- [x] `#1033` Suíte Cypress Atividade 2 Gráfico BI (`atividade2_grafico_analise.cy.js` — 8/8 aprovados)

### Sprint 5: Chatbot IA Generativa & Ajuste Fino — Atividade 3 (Concluído — 9 Cards)
- [x] `#1020` Integração Google Gemini Live (`gemini-flash-lite-latest`) + Fallback Motor Neural Local (`RNF0044.1`)
- [x] `#1021` Captação Híbrida de Preferências para 6 Clientes (`CLI-001` a `CLI-006`, Critério 3.e)
- [x] `#1022` Recomendações Personalizadas Distintas por Perfil + Prioridade de Gênero Solicitado
- [x] `#1024` Busca Assistida, Dúvidas sobre Obras, Trilhas, Guardrails de Escopo e Zero Emojis (`RNF0044.2`)
- [x] `#1025` Interação Direta nos Cards do Chat: Botões `Ver Obra` (Modal de Detalhes) e `+ Carrinho`
- [x] `#1026` Avaliação `Útil / Não útil` no Chat com Persistência RLHF em `localStore.json` (Critério 3.d)
- [x] `#1023` Treinamento Supervisionado (52 vendas + 24 feedbacks, 15 épocas, Loss 0,0465, Acurácia 95,33%) e Dataset `.jsonl` (Critério 3.c)
- [x] `#1034` Painel Administrativo de IA (`/admin/ia.html`) com Auditoria Live dos 6 Clientes e Retreinamento 1-Clique
- [x] `#1027` Suíte Cypress Atividade 3 (`atividade3_chatbot_ia.cy.js` — 3/3 specs / 8 cenários aprovados)
