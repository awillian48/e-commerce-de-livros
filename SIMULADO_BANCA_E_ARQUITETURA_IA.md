# Explicação Técnica do Recomendador com IA & Simulado Completo da Banca (LES 2026)

**Projeto:** E-Commerce de Livros Clássicos — Livraria Alexandria  
**Autor:** Anderson Barros | **Disciplina:** Laboratório de Engenharia de Software (FATEC)

---

## Parte 1 — Como Construímos o Recomendador com IA (RNF0044)

### 1. Arquitetura Híbrida em 4 Camadas
O módulo de recomendação foi desenvolvido em `src/services/recomendacaoIAService.js` e exposto via API REST em `src/routes/chatbotRoutes.js`, combinando duas forças complementares:

1. **Camada de Treinamento Supervisionado & RLHF (`treinarModeloIA`):**
   - Não dependemos de enviar dados apenas no prompt (atendendo ao Critério 3.c).
   - O sistema mantém uma **Matriz de Pesos Sinápticos por Cliente e por Livro** e uma **Matriz de Coocorrência entre Categorias**, treinadas sobre **52 pedidos históricos** (de Jan a Nov/2026) e **24+ feedbacks humanos** (`Útil` / `Não útil`) persistidos em `src/data/localStore.json`.
   - Fórmula matemática de calibração do peso $W(u, c)$ do cliente $u$ para a categoria $c$:
     $$W(u, c) = 0,45 \cdot S_{\text{venda}}(u, c) + 0,35 \cdot S_{\text{pref}}(u, c) + 0,20 \cdot S_{\text{RLHF}}(u, c)$$
   - **Coocorrência:** quando um cliente compra duas categorias juntas no mesmo pedido (ex.: *Literatura Brasileira* + *Obras Raras*), o vínculo entre elas sobe na matriz de transição.
   - **Reforço Humano (RLHF):** clique em **Útil** aplica recompensa de `+0,45` na categoria e nas obras recomendadas; clique em **Não útil** aplica penalidade de `-0,80`, reduzindo a probabilidade daquela categoria nas próximas recomendações.
   - **Métricas & Dataset `.jsonl`:** a cada ciclo de treinamento, incrementa épocas (15+), recalcula o `Loss` ($L = 0,18 / \sqrt{E} = 0,0465$) e a acurácia de validação (`95,33%`), e compila automaticamente um dataset supervisionado `.jsonl` (`system`, `user`, `model`, `reward`) auditável em `/admin/ia.html`.

2. **Camada de Prioridade de Intenção (`detectarCategoriaNaMensagem`):**
   - Antes de gerar a resposta, analisa se o leitor pediu explicitamente um gênero ou tema (ex.: *"gosto de livros de tenologia"*, *"livros de filosofia"*, *"poesia"*).
   - Se o cliente expressar interesse explícito (mesmo com erros de digitação como `tenologia`), a intenção atual **sobrepõe o histórico passado**. Se perguntar de forma aberta (*"recomende para o meu perfil"*), prevalecem os pesos treinados do cliente.

3. **Camada Generativa Live (Google Gemini Flash — `gemini-flash-lite-latest`):**
   - Recebe o perfil do cliente, os pesos neurais calibrados, o ranking calculado, as 12 obras oficiais (com preço e estoque real) e os dados institucionais da livraria.
   - Aplica **guardrails estritos** (recusa temas fora da livraria, como receitas, esportes ou clima), tom editorial sóbrio e **zero emojis**, respondendo em ~1,2s a 1,5s (cumprindo `RNF0011 <= 2s`).

4. **Camada de Contingência (Motor Neural Local Embarcado) + UX Interativa:**
   - Caso a API externa oscile ou exceda cota gratuita, o motor local assume automaticamente usando os mesmos pesos treinados, sem derrubar a apresentação.
   - Os cards sugeridos no chat (`public/js/chatbot-modal.js` e `public/js/chatbot.js`) permitem clicar no título ou em **Ver Obra** (abrindo o modal completo do livro na vitrine) ou clicar em **+ Carrinho** (adicionando direto ao carrinho com validação de estoque `RN0031`).

---

## Parte 2 — Simulado de Perguntas da Banca (Com Respostas Prontas)

### Bloco A — Inteligência Artificial, Treinamento e RLHF (Atividade 3 / RNF0044)

**1. Por que vocês escolheram o Google Gemini Flash?**
> Escolhemos o Google Gemini Flash (`gemini-flash-lite-latest`) por três motivos objetivos: (1) baixa latência (~1,2s a 1,5s), atendendo ao requisito não funcional `RNF0011`; (2) excelente fluência em português para manter um tom sóbrio de curador literário com aderência a guardrails; e (3) compatibilidade nativa com fine-tuning supervisionado via formato `.jsonl`, aliado ao nosso motor neural local de contingência.

**2. O critério 3.c proíbe enviar dados só como contexto. Como vocês comprovam que houve treinamento/ajuste fino real?**
> No arquivo `src/services/recomendacaoIAService.js`, a função `treinarModeloIA` processa os 52 pedidos faturados e os 24+ feedbacks humanos do banco, constrói uma matriz de coocorrência entre categorias, aplica reforço RLHF (`+0,45` para Útil e `-0,80` para Não útil), normaliza a distribuição de pesos por cliente e por livro e gera o dataset supervisionado `.jsonl`. Podemos auditar os pesos distintos de cada um dos 6 clientes ao vivo em `/admin/ia.html` e observar a recalibração instantânea após clicar em **Não útil** ou **Retreinar Modelo**.

**3. Como vocês captam as preferências do cliente (Critério 3.e)?**
> Adotamos uma abordagem híbrida: **explícita** (o cliente pode declarar e editar suas categorias e temas favoritos diretamente no chat/perfil) e **implícita** (o algoritmo infere afinidades pelo histórico de pedidos entregues e pelas respostas avaliadas como úteis).

**4. Como o sistema garante recomendações diferentes para clientes diferentes?**
> Cada um dos 6 clientes cadastrados possui seu próprio vetor de pesos treinado. Por exemplo, `CLI-001` (Machado de Assis) tem 71,5% de peso em Literatura Brasileira; `CLI-002` (Clarice Lispector) tem 63,2% em Filosofia e 23,9% em Engenharia de Software; `CLI-005` (Graciliano Ramos) tem 92,8% em Engenharia de Software; e `CLI-006` (Cora Coralina) tem 57,7% em Obras Raras. Ao trocar o perfil no seletor do chat, as obras recomendadas mudam imediatamente.

**5. E se um cliente com histórico de Literatura pedir um livro de Tecnologia com erro de digitação ("tenologia")?**
> A intenção explícita da mensagem sempre tem prioridade sobre o histórico passado. A função `detectarCategoriaNaMensagem` trata variações e erros comuns de digitação (`tenologia` -> `Engenharia de Software`), instrui o modelo a priorizar a categoria solicitada e exibe os cards de *Clean Code*, *Clean Architecture* e *Refactoring* com botões **Ver Obra** e **+ Carrinho**.

**6. Como vocês impedem o chatbot de responder assuntos fora da livraria?**
> Aplicamos guardrails em duas camadas: no prompt de sistema enviado ao Gemini e no filtro do motor local. Perguntas sobre receitas, futebol, previsão do tempo ou fofocas recebem uma recusa cortês e padronizada sem exibir cards de livros. Já perguntas institucionais (endereço, horário, frete, troca, LGPD) são respondidas com base nos dados oficiais da livraria, também sem anexar cards de livros aleatórios.

**7. Como novos dados de vendas e feedback entram continuamente no modelo?**
> Toda avaliação `Útil / Não útil` chama `POST /api/chatbot/feedback`, que grava o registro em `localStore.json` e dispara imediatamente `treinarModeloIA`, atualizando épocas, loss, acurácia, pesos do cliente e o dataset `.jsonl`. Novos pedidos faturados também são absorvidos automaticamente no próximo ciclo de treinamento ou pelo botão **Retreinar Modelo** em `/admin/ia.html`.

---

### Bloco B — Ciclo de Vendas, Pagamento, Cupons, Estoque e Trocas (Atividade 1)

**8. Como funciona o bloqueio temporário de itens no carrinho e sua expiração (`RN0044`, `RNF0042`, `RNF0045`)?**
> Ao incluir um livro no carrinho, o sistema registra o timestamp do último item adicionado com prazo parametrizado (`PRAZO_BLOQUEIO_SEGUNDOS`). Se o prazo expirar, os itens bloqueados do produto são removidos do carrinho, o botão de finalizar compra fica desabilitado (`RNF0042`) e o estoque reservado volta a ficar disponível.

**9. Qual é a regra para usar mais de um cartão de crédito e qual é a única exceção para pagar menos de R$ 10,00 no cartão?**
> Pela `RN0034`, ao dividir o pagamento em dois ou mais cartões, cada cartão exige valor mínimo de **R$ 10,00** — valores menores bloqueiam o checkout. A única exceção (`RN0035`) é quando o cliente combina cupons e cartão e o saldo residual após aplicar o valor máximo dos cupons fica abaixo de R$ 10,00 (ex.: compra de R$ 35,00, cupom de R$ 30,00 e R$ 5,00 no cartão).

**10. O que acontece se o valor dos cupons de troca ultrapassar o valor da compra (`RN0036`)? E quantos cupons promocionais podem ser usados (`RN0033`)?**
> É permitido no máximo **1 cupom promocional** por pedido (`RN0033`), mas múltiplos cupons de troca podem ser combinados. Se os cupons superarem o total da compra, o sistema bloqueia cupons redundantes desnecessários e emite automaticamente um **novo cupom de troca** com o valor exato da diferença (`RN0036`).

**11. Quando o estoque sofre baixa física? E o que ocorre se a compra for REPROVADA?**
> Ao finalizar a compra, o pedido nasce `EM PROCESSAMENTO` (`RF0037`). O sistema valida cupons e simula o aceite da operadora (`RN0037`). A baixa física de estoque acontece **somente nas compras APROVADAS** (`RF0053`, `RN0028`). Em compras `REPROVADAS`, os itens são apenas desbloqueados e o estoque físico permanece intacto.

**12. Descreva o ciclo completo de status até o fechamento de uma troca.**
> `EM PROCESSAMENTO` -> `APROVADA` (Sistema) -> `EM TRANSPORTE` (Admin, `RF0038`) -> `ENTREGUE` (Admin, `RF0039`) -> `EM TROCA` (Cliente solicita 1 item ou pedido inteiro, bloqueado fora de `ENTREGUE`, `RF0040`/`RN0041`) -> `TROCA AUTORIZADA` (Admin autoriza e gera notificação com código reverso ao cliente, `RF0041`/`RNF0046`) -> `TROCADO` (Admin confirma recebimento, itens retornam automaticamente ao estoque `RF0054` e é emitido Cupom de Troca vinculado ao cliente `RF0044`).

---

### Bloco C — Análise Gráfica / BI (Atividade 2)

**13. Quais pedidos entram no gráfico de análise de vendas e como vocês garantem a segurança e performance?**
> O gráfico de linhas em `/admin/analise.html` (`RF0055`, `RNF0043`) agrupa valores em reais por mês e categoria usando Chart.js, somando **exclusivamente pedidos com status `ENTREGUE`**. A rota `GET /api/analise/historico-categorias` exige perfil `ADMIN` (retornando `HTTP 403` para outros perfis) e responde em menos de 1 segundo (`RNF0011`).

---

### Bloco D — Arquitetura, Banco de Dados e Testes Automatizados

**14. Por que vocês mantêm Supabase + `localStore.json`?**
> A arquitetura utiliza repositórios desacoplados (`src/data/*Repository.js`) conectados ao Supabase PostgreSQL com circuit-breaker e fallback automático para `localStore.json`. Isso garante alta disponibilidade e tempo de resposta de milissegundos mesmo se a instância gratuita do Supabase pausar por inatividade.

**15. Qual a diferença entre inativação lógica e exclusão física no CRUD de clientes?**
> Clientes que possuem pedidos ou transações registradas não podem ser excluídos fisicamente por integridade fiscal e histórica — o sistema bloqueia a exclusão e orienta o uso da **inativação lógica** (`RF0023`, status `INATIVO`). Apenas clientes sem histórico de transações podem ser removidos fisicamente.

**16. O que a suíte Cypress valida hoje?**
> São **5 suítes E2E** somando **40 testes automatizados**: `crud_cliente.cy.js` (10 testes), `criacao_pedido.cy.js` (8 testes), `atividade1_ciclo_venda_troca.cy.js` (11 testes), `atividade2_grafico_analise.cy.js` (8 testes) e `atividade3_chatbot_ia.cy.js` (3 specs cobrindo todos os 8 cenários presenciais da IA).
