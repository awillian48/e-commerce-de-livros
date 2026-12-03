/**
 * Local Data Store & Fallback Engine
 * Fornece persistência local de altíssima velocidade e resiliência para:
 * - Livros e Estoque (RF0031, RF0032, RN0031, RF0053, RF0054, RN0028)
 * - Pedidos e Ciclo de Vida de Status (RF0037, RN0037, RN0038, RF0038, RN0039, RF0039, RN0040)
 * - Cupons Promocionais e de Troca (RN0033, RN0036, RF0044)
 * - Solicitações de Troca (RF0040, RF0041, RF0042, RF0043, RN0041, RN0042, RN0043)
 * - Notificações de Troca do Cliente (RNF0046)
 * - Bloqueio Temporário do Carrinho (RN0044, RNF0042, RNF0045)
 */

import fs from 'fs';
import path from 'path';

const STORE_FILE = path.resolve('src/data/localStore.json');
export const DADOS_INSTITUCIONAIS_LIVRARIA = {
  "nome": "Livraria Alexandria",
  "slogan": "Acervo Clássico & Obras Históricas",
  "anoFundacao": 1899,
  "fundadores": "Comendador Bento Santiago e livreiros do Rio de Janeiro Imperial",
  "missao": "Preservar e difundir os maiores clássicos da literatura brasileira, mundial e da engenharia do conhecimento com rigor curatorial e edições de excelência.",
  "endereco": {
    "logradouro": "Rua das Letras Clássicas, nº 1899",
    "complemento": "Edifício Machado de Assis, Salão Principal",
    "bairro": "Bairro Imperial",
    "cidade": "Rio de Janeiro",
    "estado": "RJ",
    "cep": "20040-002",
    "referencia": "Próximo à histórica Confeitaria Colombo e ao Centro Cultural da Marinha"
  },
  "horarioFuncionamento": {
    "lojaFisica": "Segunda a Sexta-feira das 08h30 às 19h00; Sábados das 09h00 às 14h00. Fechado aos domingos e feriados nacionais.",
    "atendimentoOnline": "Atendimento virtual contínuo 24h via Chatbot e e-commerce; suporte humano de Segunda a Sábado das 08h00 às 20h00."
  },
  "contatos": {
    "email": "contato@alexandria.com.br",
    "telefone": "(21) 3210-1899",
    "whatsapp": "(21) 98765-1899",
    "ouvidoria": "ouvidoria@alexandria.com.br"
  },
  "politicaFrete": {
    "regras": "Cálculo baseado no CEP de entrega e no peso/dimensões dos livros (RF0034). Compras a partir de R$ 200,00 contam com Frete Grátis para todo o Brasil.",
    "tarifasRegionais": [
      {
        "regiao": "Sudeste (SP, RJ, MG, ES)",
        "valor": 15.0,
        "prazo": "2 a 4 dias úteis"
      },
      {
        "regiao": "Sul (PR, SC, RS)",
        "valor": 20.0,
        "prazo": "3 a 5 dias úteis"
      },
      {
        "regiao": "Centro-Oeste & Nordeste",
        "valor": 25.0,
        "prazo": "5 a 8 dias úteis"
      },
      {
        "regiao": "Norte",
        "valor": 28.0,
        "prazo": "7 a 10 dias úteis"
      }
    ],
    "retiradaBalcao": "Disponível gratuitamente em nossa loja física no Bairro Imperial (Rio de Janeiro), liberada em até 2 horas úteis após a aprovação do pedido."
  },
  "politicaPagamento": {
    "cartaoCredito": "Aceitamos as bandeiras Visa, Mastercard, Elo e Amex em até 4x sem juros (ou até 10x com acréscimo operacional). É permitido o pagamento utilizando múltiplos cartões de crédito em uma mesma compra (RF0036).",
    "cupons": "Aceitamos Cupons Promocionais (ex.: PROMO10 concedendo 10% de desconto) e Cupons de Troca gerados pelo sistema vinculados ao CPF do cliente, cumulativos com cartão de crédito (RF0036, RF0044)."
  },
  "politicaTrocasDevolucoes": {
    "prazo": "O cliente pode solicitar a troca de um item específico ou de todo o pedido em até 7 dias corridos após a entrega confirmada (status ENTREGUE, RF0040, RN0041).",
    "fluxo": "A solicitação é feita diretamente na tela 'Meus Pedidos'. O pedido passa para 'EM TROCA' (RF0042) e é analisado pelo Administrador. Ao ser autorizada (status 'TROCA AUTORIZADA', RF0041), o cliente envia as obras. Ao confirmar o recebimento (status 'TROCADO', RF0043, RN0042), os itens retornam automaticamente ao saldo de estoque disponível (RN0042, RF0054) e o sistema emite um Cupom de Troca no valor exato dos produtos, sem prazo de expiração, vinculado ao CPF do cliente (RF0043, RF0044).",
    "reversaoEstoque": "Ao confirmar o recebimento do item em troca, os exemplares são reintegrados automaticamente ao saldo de estoque disponível (RN0042, RF0054)."
  },
  "politicaPrivacidadeLGPD": {
    "resumo": "A Livraria Alexandria cumpre rigorosamente as diretrizes da LGPD (Lei nº 13.709/2018). Todos os dados cadastrais, senhas com hash seguro e pagamentos com tokenização bancária são protegidos com total sigilo e não são compartilhados com terceiros."
  }
};


// 12 Livros Oficiais do Catálogo
const LIVROS_INICIAIS = [
  {
    id: 'b1010001-0000-0000-0000-000000000001',
    codigo: 'LIV-001',
    titulo: 'Dom Casmurro (Edição Luxo)',
    autor: 'Machado de Assis',
    categoria: 'Literatura Brasileira',
    categoria_id: 'cat-1',
    isbn: '9788535910841',
    ano: 2021,
    edicao: '3ª Edição',
    editora: 'Antofágica',
    numero_paginas: 400,
    sinopse: 'Um dos maiores clássicos da literatura brasileira narrado por Bentinho sobre a dúvida de Capitu.',
    preco_custo: 34.00,
    preco_venda: 45.90,
    peso_kg: 0.65,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000002',
    codigo: 'LIV-002',
    titulo: 'O Cortiço',
    autor: 'Aluísio Azevedo',
    categoria: 'Literatura Brasileira',
    categoria_id: 'cat-1',
    isbn: '9788508040377',
    ano: 2020,
    edicao: '2ª Edição',
    editora: 'Ática',
    numero_paginas: 304,
    sinopse: 'Marco do naturalismo brasileiro retratando a vida em uma habitação coletiva no Rio.',
    preco_custo: 26.00,
    preco_venda: 38.00,
    peso_kg: 0.45,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1543002588-bfa74002ed7e?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000003',
    codigo: 'LIV-003',
    titulo: 'Clean Code: A Handbook of Agile Software Craftsmanship',
    autor: 'Robert C. Martin',
    categoria: 'Engenharia de Software',
    categoria_id: 'cat-2',
    isbn: '9780132350884',
    ano: 2009,
    edicao: '1ª Edição',
    editora: 'Alta Books',
    numero_paginas: 464,
    sinopse: 'Guia definitivo de boas práticas, refatoração e código limpo para desenvolvedores.',
    preco_custo: 62.00,
    preco_venda: 89.90,
    peso_kg: 0.80,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1532012164546-f432f2e3777a?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000004',
    codigo: 'LIV-004',
    titulo: 'A Hora da Estrela (Capa Dura)',
    autor: 'Clarice Lispector',
    categoria: 'Literatura Brasileira',
    categoria_id: 'cat-1',
    isbn: '9788535928129',
    ano: 2020,
    edicao: 'Edição Especial',
    editora: 'Rocco',
    numero_paginas: 96,
    sinopse: 'A comovente história da alagoana Macabéa narrada pelo escritor Rodrigo S.M.',
    preco_custo: 29.00,
    preco_venda: 42.50,
    peso_kg: 0.35,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000005',
    codigo: 'LIV-005',
    titulo: 'Grande Sertão: Veredas (Edição Especial)',
    autor: 'João Guimarães Rosa',
    categoria: 'Obras Raras',
    categoria_id: 'cat-4',
    isbn: '9788535932133',
    ano: 2019,
    edicao: 'Capa Dura',
    editora: 'Companhia das Letras',
    numero_paginas: 600,
    sinopse: 'A monumental narrativa de Riobaldo sobre o sertão, o amor e o pacto.',
    preco_custo: 190.00,
    preco_venda: 310.00,
    peso_kg: 1.10,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000006',
    codigo: 'LIV-006',
    titulo: 'Crítica da Razão Pura',
    autor: 'Immanuel Kant',
    categoria: 'Filosofia',
    categoria_id: 'cat-3',
    isbn: '9788532651112',
    ano: 2018,
    edicao: '4ª Edição',
    editora: 'Vozes',
    numero_paginas: 680,
    sinopse: 'Uma das obras filosóficas mais influentes da história sobre os limites do conhecimento humano.',
    preco_custo: 75.00,
    preco_venda: 110.00,
    peso_kg: 0.95,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1495640388908-05fa85288e61?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000007',
    codigo: 'LIV-007',
    titulo: 'Clean Architecture: A Craftsman Guide to Software Structure',
    autor: 'Robert C. Martin',
    categoria: 'Engenharia de Software',
    categoria_id: 'cat-2',
    isbn: '9780134494166',
    ano: 2017,
    edicao: '1ª Edição',
    editora: 'Alta Books',
    numero_paginas: 432,
    sinopse: 'Padrões essenciais de arquitetura desacoplada, separação de preocupações e testes.',
    preco_custo: 95.00,
    preco_venda: 149.00,
    peso_kg: 0.75,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1532012164546-f432f2e3777a?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000008',
    codigo: 'LIV-008',
    titulo: 'Refactoring: Improving the Design of Existing Code',
    autor: 'Martin Fowler',
    categoria: 'Engenharia de Software',
    categoria_id: 'cat-2',
    isbn: '9780134757599',
    ano: 2018,
    edicao: '2ª Edição',
    editora: 'Addison-Wesley',
    numero_paginas: 448,
    sinopse: 'Catálogo indispensável de técnicas comprovadas para transformar código legado.',
    preco_custo: 115.00,
    preco_venda: 175.50,
    peso_kg: 0.85,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000009',
    codigo: 'LIV-009',
    titulo: 'Memórias Póstumas de Brás Cubas',
    autor: 'Machado de Assis',
    categoria: 'Literatura Brasileira',
    categoria_id: 'cat-1',
    isbn: '9788535914849',
    ano: 2019,
    edicao: 'Edição Especial',
    editora: 'Antofágica',
    numero_paginas: 368,
    sinopse: 'Obra prima do realismo com o defunto autor narrando suas desilusões com fina ironia.',
    preco_custo: 50.00,
    preco_venda: 78.90,
    peso_kg: 0.55,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000010',
    codigo: 'LIV-010',
    titulo: 'Primeira Edição Fac-similar: Os Lusíadas (1572)',
    autor: 'Luís de Camões',
    categoria: 'Obras Raras',
    categoria_id: 'cat-4',
    isbn: '9789722718900',
    ano: 2015,
    edicao: 'Fac-similar',
    editora: 'Imprensa Nacional',
    numero_paginas: 520,
    sinopse: 'Reprodução integral e histórica em encadernação de luxo da célebre edição de 1572.',
    preco_custo: 280.00,
    preco_venda: 450.00,
    peso_kg: 1.40,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000011',
    codigo: 'LIV-011',
    titulo: 'Genealogia da Moral',
    autor: 'Friedrich Nietzsche',
    categoria: 'Filosofia',
    categoria_id: 'cat-3',
    isbn: '9788572323864',
    ano: 2019,
    edicao: '3ª Edição',
    editora: 'Companhia das Letras',
    numero_paginas: 176,
    sinopse: 'Três dissertações provocativas sobre a origem dos conceitos morais de bem e mal.',
    preco_custo: 55.00,
    preco_venda: 85.00,
    peso_kg: 0.35,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1495640388908-05fa85288e61?auto=format&fit=crop&q=80&w=400'
  },
  {
    id: 'b1010001-0000-0000-0000-000000000012',
    codigo: 'LIV-012',
    titulo: 'O Alienista & Contos Fluminenses',
    autor: 'Machado de Assis',
    categoria: 'Literatura Brasileira',
    categoria_id: 'cat-1',
    isbn: '9788572329989',
    ano: 2021,
    edicao: '1ª Edição',
    editora: 'Penguin Clássicos',
    numero_paginas: 240,
    sinopse: 'A clássica sátira de Simão Bacamarte e a Casa Verde em Itaguaí.',
    preco_custo: 35.00,
    preco_venda: 54.00,
    peso_kg: 0.40,
    status: 'ATIVO',
    capa_url: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&q=80&w=400'
  }
];

function obterEstoquePadrao() {
  return {
    'b1010001-0000-0000-0000-000000000001': { quantidade: 28, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000002': { quantidade: 4, quantidade_bloqueada: 0, status: 'BAIXO_ESTOQUE' },
    'b1010001-0000-0000-0000-000000000003': { quantidade: 15, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000004': { quantidade: 0, quantidade_bloqueada: 0, status: 'ESGOTADO' },
    'b1010001-0000-0000-0000-000000000005': { quantidade: 6, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000006': { quantidade: 15, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000007': { quantidade: 15, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000008': { quantidade: 15, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000009': { quantidade: 15, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000010': { quantidade: 3, quantidade_bloqueada: 0, status: 'BAIXO_ESTOQUE' },
    'b1010001-0000-0000-0000-000000000011': { quantidade: 15, quantidade_bloqueada: 0, status: 'DISPONÍVEL' },
    'b1010001-0000-0000-0000-000000000012': { quantidade: 15, quantidade_bloqueada: 0, status: 'DISPONÍVEL' }
  };
}

function obterCuponsPadrao() {
  return [
    { id: 'cup-1', codigo: 'PROMO10', tipo: 'PROMOCIONAL', valor: 10.00, utilizado: false, data_validade: '2026-12-31', cliente_id: null },
    { id: 'cup-2', codigo: 'PROMO20', tipo: 'PROMOCIONAL', valor: 20.00, utilizado: false, data_validade: '2026-12-31', cliente_id: null },
    { id: 'cup-3', codigo: 'TR-2026-88', tipo: 'TROCA', valor: 20.00, utilizado: false, data_validade: '2026-12-31', cliente_id: 'CLI-001' },
    { id: 'cup-4', codigo: 'TR-2026-99', tipo: 'TROCA', valor: 15.50, utilizado: false, data_validade: '2026-12-31', cliente_id: 'CLI-001' },
    { id: 'cup-5', codigo: 'TR-TROCA20', tipo: 'TROCA', valor: 20.00, utilizado: false, data_validade: '2026-12-31', cliente_id: null },
    { id: 'cup-6', codigo: 'TR-TROCA50', tipo: 'TROCA', valor: 50.00, utilizado: false, data_validade: '2026-12-31', cliente_id: null }
  ];
}

function obterPedidosPadrao() {
  return [
    // --- NOVEMBRO / 2025 (Período Oficial Entrega Final: 10/11/2025 a 15/03/2026) ---
    {
      id: 'PED-2025-111',
      cliente_id: 'CLI-001',
      data: '2025-11-12',
      valor_subtotal: 137.70,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 147.70,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25111-1', pedido_id: 'PED-2025-111', livro_id: 'b1010001-0000-0000-0000-000000000001', titulo_livro: 'Dom Casmurro (Edição Luxo)', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 3, preco_unitario: 45.90, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25111-1', forma_pagamento: 'CARTAO_CREDITO', valor: 147.70, status: 'APROVADO' }]
    },
    {
      id: 'PED-2025-112',
      cliente_id: 'CLI-003',
      data: '2025-11-18',
      valor_subtotal: 238.90,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 248.90,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-003', codigo: 'CLI-003', nome: 'Carlos Drummond de Andrade', cpf: '312.654.890-22', email: 'drummond@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25112-1', pedido_id: 'PED-2025-112', livro_id: 'b1010001-0000-0000-0000-000000000003', titulo_livro: 'Clean Code: A Handbook of Agile Software Craftsmanship', autor: 'Robert C. Martin', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 89.90, status_item: 'ENTREGUE' },
        { id: 'it-25112-2', pedido_id: 'PED-2025-112', livro_id: 'b1010001-0000-0000-0000-000000000007', titulo_livro: 'Clean Architecture', autor: 'Robert C. Martin', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 149.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25112-1', forma_pagamento: 'CARTAO_CREDITO', valor: 248.90, status: 'APROVADO' }]
    },
    {
      id: 'PED-2025-113',
      cliente_id: 'CLI-004',
      data: '2025-11-24',
      valor_subtotal: 195.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 205.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-004', codigo: 'CLI-004', nome: 'Cecília Meireles', cpf: '456.789.123-33', email: 'cecilia@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25113-1', pedido_id: 'PED-2025-113', livro_id: 'b1010001-0000-0000-0000-000000000006', titulo_livro: 'Crítica da Razão Pura', autor: 'Immanuel Kant', categoria: 'Filosofia', quantidade: 1, preco_unitario: 110.00, status_item: 'ENTREGUE' },
        { id: 'it-25113-2', pedido_id: 'PED-2025-113', livro_id: 'b1010001-0000-0000-0000-000000000011', titulo_livro: 'Genealogia da Moral', autor: 'Friedrich Nietzsche', categoria: 'Filosofia', quantidade: 1, preco_unitario: 85.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25113-1', forma_pagamento: 'CARTAO_CREDITO', valor: 205.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2025-114',
      cliente_id: 'CLI-006',
      data: '2025-11-28',
      valor_subtotal: 310.00,
      valor_frete: 16.00,
      valor_desconto: 0.00,
      valor_total: 326.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-006', codigo: 'CLI-006', nome: 'Cora Coralina', cpf: '678.901.234-55', email: 'cora@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25114-1', pedido_id: 'PED-2025-114', livro_id: 'b1010001-0000-0000-0000-000000000005', titulo_livro: 'Grande Sertão: Veredas (Edição Especial)', autor: 'João Guimarães Rosa', categoria: 'Obras Raras', quantidade: 1, preco_unitario: 310.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25114-1', forma_pagamento: 'CARTAO_CREDITO', valor: 326.00, status: 'APROVADO' }]
    },

    // --- DEZEMBRO / 2025 (Período Oficial Entrega Final: 10/11/2025 a 15/03/2026) ---
    {
      id: 'PED-2025-121',
      cliente_id: 'CLI-001',
      data: '2025-12-05',
      valor_subtotal: 186.90,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 196.90,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25121-1', pedido_id: 'PED-2025-121', livro_id: 'b1010001-0000-0000-0000-000000000009', titulo_livro: 'Memórias Póstumas de Brás Cubas', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 1, preco_unitario: 78.90, status_item: 'ENTREGUE' },
        { id: 'it-25121-2', pedido_id: 'PED-2025-121', livro_id: 'b1010001-0000-0000-0000-000000000012', titulo_livro: 'O Alienista & Contos Fluminenses', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 2, preco_unitario: 54.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25121-1', forma_pagamento: 'CARTAO_CREDITO', valor: 196.90, status: 'APROVADO' }]
    },
    {
      id: 'PED-2025-122',
      cliente_id: 'CLI-005',
      data: '2025-12-11',
      valor_subtotal: 351.00,
      valor_frete: 14.00,
      valor_desconto: 0.00,
      valor_total: 365.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-005', codigo: 'CLI-005', nome: 'Graciliano Ramos', cpf: '567.890.123-44', email: 'graciliano@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25122-1', pedido_id: 'PED-2025-122', livro_id: 'b1010001-0000-0000-0000-000000000008', titulo_livro: 'Refactoring: Improving the Design of Existing Code', autor: 'Martin Fowler', categoria: 'Engenharia de Software', quantidade: 2, preco_unitario: 175.50, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25122-1', forma_pagamento: 'CARTAO_CREDITO', valor: 365.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2025-123',
      cliente_id: 'CLI-004',
      data: '2025-12-16',
      valor_subtotal: 220.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 230.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-004', codigo: 'CLI-004', nome: 'Cecília Meireles', cpf: '456.789.123-33', email: 'cecilia@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25123-1', pedido_id: 'PED-2025-123', livro_id: 'b1010001-0000-0000-0000-000000000006', titulo_livro: 'Crítica da Razão Pura', autor: 'Immanuel Kant', categoria: 'Filosofia', quantidade: 2, preco_unitario: 110.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25123-1', forma_pagamento: 'CARTAO_CREDITO', valor: 230.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2025-124',
      cliente_id: 'CLI-006',
      data: '2025-12-22',
      valor_subtotal: 450.00,
      valor_frete: 16.00,
      valor_desconto: 0.00,
      valor_total: 466.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-006', codigo: 'CLI-006', nome: 'Cora Coralina', cpf: '678.901.234-55', email: 'cora@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-25124-1', pedido_id: 'PED-2025-124', livro_id: 'b1010001-0000-0000-0000-000000000010', titulo_livro: 'Primeira Edição Fac-similar: Os Lusíadas (1572)', autor: 'Luís de Camões', categoria: 'Obras Raras', quantidade: 1, preco_unitario: 450.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-25124-1', forma_pagamento: 'CARTAO_CREDITO', valor: 466.00, status: 'APROVADO' }]
    },

    // --- JANEIRO / 2026 ---
    {
      id: 'PED-2026-011',
      cliente_id: 'CLI-001',
      data: '2026-01-15',
      valor_subtotal: 91.80,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 101.80,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-011-1', pedido_id: 'PED-2026-011', livro_id: 'b1010001-0000-0000-0000-000000000001', titulo_livro: 'Dom Casmurro (Edição Luxo)', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 2, preco_unitario: 45.90, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-011-1', forma_pagamento: 'CARTAO_CREDITO', valor: 101.80, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-012',
      cliente_id: 'CLI-002',
      data: '2026-01-28',
      valor_subtotal: 450.00,
      valor_frete: 15.00,
      valor_desconto: 0.00,
      valor_total: 465.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-012-1', pedido_id: 'PED-2026-012', livro_id: 'b1010001-0000-0000-0000-000000000010', titulo_livro: 'Primeira Edição Fac-similar: Os Lusíadas (1572)', autor: 'Luís de Camões', categoria: 'Obras Raras', quantidade: 1, preco_unitario: 450.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-012-1', forma_pagamento: 'CARTAO_CREDITO', valor: 465.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-013',
      cliente_id: 'CLI-001',
      data: '2026-01-30',
      valor_subtotal: 85.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 95.00,
      status: 'REPROVADA', // NÃO DEVE ENTRAR NO BI
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-013-1', pedido_id: 'PED-2026-013', livro_id: 'b1010001-0000-0000-0000-000000000011', titulo_livro: 'Genealogia da Moral', autor: 'Friedrich Nietzsche', categoria: 'Filosofia', quantidade: 1, preco_unitario: 85.00, status_item: 'REPROVADA' }
      ],
      pagamentos_pedido: [{ id: 'pag-013-1', forma_pagamento: 'CARTAO_CREDITO', valor: 95.00, status: 'REPROVADO' }]
    },

    // --- FEVEREIRO / 2026 ---
    {
      id: 'PED-2026-021',
      cliente_id: 'CLI-001',
      data: '2026-02-10',
      valor_subtotal: 54.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 64.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-021-1', pedido_id: 'PED-2026-021', livro_id: 'b1010001-0000-0000-0000-000000000012', titulo_livro: 'O Alienista & Contos Fluminenses', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 1, preco_unitario: 54.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-021-1', forma_pagamento: 'CARTAO_CREDITO', valor: 64.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-022',
      cliente_id: 'CLI-002',
      data: '2026-02-18',
      valor_subtotal: 110.00,
      valor_frete: 12.00,
      valor_desconto: 0.00,
      valor_total: 122.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-022-1', pedido_id: 'PED-2026-022', livro_id: 'b1010001-0000-0000-0000-000000000006', titulo_livro: 'Crítica da Razão Pura', autor: 'Immanuel Kant', categoria: 'Filosofia', quantidade: 1, preco_unitario: 110.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-022-1', forma_pagamento: 'PIX', valor: 122.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-023',
      cliente_id: 'CLI-001',
      data: '2026-02-25',
      valor_subtotal: 89.90,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 99.90,
      status: 'APROVADA', // NÃO DEVE ENTRAR NO BI
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-023-1', pedido_id: 'PED-2026-023', livro_id: 'b1010001-0000-0000-0000-000000000003', titulo_livro: 'Clean Code', autor: 'Robert C. Martin', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 89.90, status_item: 'APROVADA' }
      ],
      pagamentos_pedido: [{ id: 'pag-023-1', forma_pagamento: 'CARTAO_CREDITO', valor: 99.90, status: 'APROVADO' }]
    },

    // --- MARÇO / 2026 ---
    {
      id: 'PED-2026-031',
      cliente_id: 'CLI-001',
      data: '2026-03-05',
      valor_subtotal: 149.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 159.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-031-1', pedido_id: 'PED-2026-031', livro_id: 'b1010001-0000-0000-0000-000000000007', titulo_livro: 'Clean Architecture', autor: 'Robert C. Martin', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 149.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-031-1', forma_pagamento: 'CARTAO_CREDITO', valor: 159.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-032',
      cliente_id: 'CLI-002',
      data: '2026-03-22',
      valor_subtotal: 175.50,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 185.50,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-032-1', pedido_id: 'PED-2026-032', livro_id: 'b1010001-0000-0000-0000-000000000008', titulo_livro: 'Refactoring: Improving Code', autor: 'Martin Fowler', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 175.50, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-032-1', forma_pagamento: 'CARTAO_CREDITO', valor: 185.50, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-033',
      cliente_id: 'CLI-001',
      data: '2026-03-25',
      valor_subtotal: 78.90,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 88.90,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-033-1', pedido_id: 'PED-2026-033', livro_id: 'b1010001-0000-0000-0000-000000000009', titulo_livro: 'Memórias Póstumas de Brás Cubas', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 1, preco_unitario: 78.90, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-033-1', forma_pagamento: 'CARTAO_CREDITO', valor: 88.90, status: 'APROVADO' }]
    },

    // --- AGOSTO / 2026 ---
    {
      id: 'PED-2026-081',
      cliente_id: 'CLI-001',
      data: '2026-08-05',
      valor_subtotal: 149.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 159.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-081-1', pedido_id: 'PED-2026-081', livro_id: 'b1010001-0000-0000-0000-000000000007', titulo_livro: 'Clean Architecture', autor: 'Robert C. Martin', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 149.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-081-1', forma_pagamento: 'CARTAO_CREDITO', valor: 159.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-082',
      cliente_id: 'CLI-002',
      data: '2026-08-15',
      valor_subtotal: 220.00,
      valor_frete: 15.00,
      valor_desconto: 0.00,
      valor_total: 235.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-082-1', pedido_id: 'PED-2026-082', livro_id: 'b1010001-0000-0000-0000-000000000006', titulo_livro: 'Crítica da Razão Pura', autor: 'Immanuel Kant', categoria: 'Filosofia', quantidade: 2, preco_unitario: 110.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-082-1', forma_pagamento: 'PIX', valor: 235.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-083',
      cliente_id: 'CLI-001',
      data: '2026-08-20',
      valor_subtotal: 42.50,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 52.50,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-083-1', pedido_id: 'PED-2026-083', livro_id: 'b1010001-0000-0000-0000-000000000004', titulo_livro: 'A Hora da Estrela', autor: 'Clarice Lispector', categoria: 'Literatura Brasileira', quantidade: 1, preco_unitario: 42.50, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-083-1', forma_pagamento: 'CARTAO_CREDITO', valor: 52.50, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-084',
      cliente_id: 'CLI-002',
      data: '2026-08-28',
      valor_subtotal: 310.00,
      valor_frete: 20.00,
      valor_desconto: 0.00,
      valor_total: 330.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-084-1', pedido_id: 'PED-2026-084', livro_id: 'b1010001-0000-0000-0000-000000000005', titulo_livro: 'Grande Sertão: Veredas', autor: 'João Guimarães Rosa', categoria: 'Obras Raras', quantidade: 1, preco_unitario: 310.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-084-1', forma_pagamento: 'CARTAO_CREDITO', valor: 330.00, status: 'APROVADO' }]
    },

    // --- SETEMBRO / 2026 ---
    {
      id: 'PED-2026-091',
      cliente_id: 'CLI-001',
      data: '2026-09-01',
      valor_subtotal: 91.80,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 101.80,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-091-1', pedido_id: 'PED-2026-091', livro_id: 'b1010001-0000-0000-0000-000000000001', titulo_livro: 'Dom Casmurro (Edição Luxo)', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 2, preco_unitario: 45.90, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-091-1', forma_pagamento: 'CARTAO_CREDITO', valor: 101.80, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-092',
      cliente_id: 'CLI-002',
      data: '2026-09-04',
      valor_subtotal: 310.00,
      valor_frete: 15.00,
      valor_desconto: 0.00,
      valor_total: 325.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-092-1', pedido_id: 'PED-2026-092', livro_id: 'b1010001-0000-0000-0000-000000000005', titulo_livro: 'Grande Sertão: Veredas', autor: 'João Guimarães Rosa', categoria: 'Obras Raras', quantidade: 1, preco_unitario: 310.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-092-1', forma_pagamento: 'CARTAO_CREDITO', valor: 325.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-093',
      cliente_id: 'CLI-001',
      data: '2026-09-07',
      valor_subtotal: 265.40,
      valor_frete: 12.00,
      valor_desconto: 0.00,
      valor_total: 277.40,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-093-1', pedido_id: 'PED-2026-093', livro_id: 'b1010001-0000-0000-0000-000000000003', titulo_livro: 'Clean Code', autor: 'Robert C. Martin', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 89.90, status_item: 'ENTREGUE' },
        { id: 'it-093-2', pedido_id: 'PED-2026-093', livro_id: 'b1010001-0000-0000-0000-000000000008', titulo_livro: 'Refactoring: Improving Code', autor: 'Martin Fowler', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 175.50, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-093-1', forma_pagamento: 'CARTAO_CREDITO', valor: 277.40, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-094',
      cliente_id: 'CLI-001',
      data: '2026-09-12',
      valor_subtotal: 89.90,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 99.90,
      status: 'EM TRANSPORTE', // CENÁRIO 6: SERÁ MUDADO PARA 'ENTREGUE' NO TESTE
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-094-1', pedido_id: 'PED-2026-094', livro_id: 'b1010001-0000-0000-0000-000000000001', titulo_livro: 'Dom Casmurro (Edição Luxo)', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 2, preco_unitario: 44.95, status_item: 'EM TRANSPORTE' }
      ],
      pagamentos_pedido: [{ id: 'pag-094-1', forma_pagamento: 'CARTAO_CREDITO', valor: 99.90, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-095',
      cliente_id: 'CLI-002',
      data: '2026-09-18',
      valor_subtotal: 85.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 95.00,
      status: 'APROVADA', // NÃO DEVE ENTRAR NO BI
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-095-1', pedido_id: 'PED-2026-095', livro_id: 'b1010001-0000-0000-0000-000000000011', titulo_livro: 'Genealogia da Moral', autor: 'Friedrich Nietzsche', categoria: 'Filosofia', quantidade: 1, preco_unitario: 85.00, status_item: 'APROVADA' }
      ],
      pagamentos_pedido: [{ id: 'pag-095-1', forma_pagamento: 'CARTAO_CREDITO', valor: 95.00, status: 'APROVADO' }]
    },

    // --- OUTUBRO / 2026 ---
    {
      id: 'PED-2026-101',
      cliente_id: 'CLI-001',
      data: '2026-10-05',
      valor_subtotal: 45.90,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 55.90,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-101-1', pedido_id: 'PED-2026-101', livro_id: 'b1010001-0000-0000-0000-000000000001', titulo_livro: 'Dom Casmurro (Edição Luxo)', autor: 'Machado de Assis', categoria: 'Literatura Brasileira', quantidade: 1, preco_unitario: 45.90, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-101-1', forma_pagamento: 'CARTAO_CREDITO', valor: 55.90, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-102',
      cliente_id: 'CLI-002',
      data: '2026-10-14',
      valor_subtotal: 85.00,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 95.00,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-99', email: 'clarice@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-102-1', pedido_id: 'PED-2026-102', livro_id: 'b1010001-0000-0000-0000-000000000011', titulo_livro: 'Genealogia da Moral', autor: 'Friedrich Nietzsche', categoria: 'Filosofia', quantidade: 1, preco_unitario: 85.00, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-102-1', forma_pagamento: 'CARTAO_CREDITO', valor: 95.00, status: 'APROVADO' }]
    },
    {
      id: 'PED-2026-103',
      cliente_id: 'CLI-001',
      data: '2026-10-20',
      valor_subtotal: 89.90,
      valor_frete: 10.00,
      valor_desconto: 0.00,
      valor_total: 99.90,
      status: 'ENTREGUE',
      clientes: { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
      itens_pedido: [
        { id: 'it-103-1', pedido_id: 'PED-2026-103', livro_id: 'b1010001-0000-0000-0000-000000000003', titulo_livro: 'Clean Code', autor: 'Robert C. Martin', categoria: 'Engenharia de Software', quantidade: 1, preco_unitario: 89.90, status_item: 'ENTREGUE' }
      ],
      pagamentos_pedido: [{ id: 'pag-103-1', forma_pagamento: 'CARTAO_CREDITO', valor: 99.90, status: 'APROVADO' }]
    },

    // --- CORPUS AMPLIADO DE VENDAS HISTÓRICAS (CLI-001 A CLI-006 — BI & TREINAMENTO IA RNF0044) ---
    ...(() => {
      const clientesMap = {
        'CLI-001': { id: 'CLI-001', codigo: 'CLI-001', nome: 'Machado de Assis', cpf: '123.456.789-00', email: 'machado@alexandria.com.br' },
        'CLI-002': { id: 'CLI-002', codigo: 'CLI-002', nome: 'Clarice Lispector', cpf: '987.654.321-11', email: 'clarice@alexandria.com.br' },
        'CLI-003': { id: 'CLI-003', codigo: 'CLI-003', nome: 'Carlos Drummond de Andrade', cpf: '312.654.890-22', email: 'drummond@alexandria.com.br' },
        'CLI-004': { id: 'CLI-004', codigo: 'CLI-004', nome: 'Cecília Meireles', cpf: '458.912.334-09', email: 'cecilia.meireles@alexandria.com.br' },
        'CLI-005': { id: 'CLI-005', codigo: 'CLI-005', nome: 'Graciliano Ramos', cpf: '529.741.883-55', email: 'graciliano.ramos@alexandria.com.br' },
        'CLI-006': { id: 'CLI-006', codigo: 'CLI-006', nome: 'Cora Coralina', cpf: '674.205.918-40', email: 'cora.coralina@alexandria.com.br' }
      };
      const livrosByCod = Object.fromEntries(LIVROS_INICIAIS.map(l => [l.codigo, l]));
      const defs = [
        // CLI-001 (Machado de Assis — Literatura Brasileira + Obras Raras)
        ['PED-2026-104', 'CLI-001', '2026-01-18', [['LIV-009', 1], ['LIV-012', 1]]],
        ['PED-2026-105', 'CLI-001', '2026-04-11', [['LIV-001', 1], ['LIV-002', 1]]],
        ['PED-2026-106', 'CLI-001', '2026-07-22', [['LIV-005', 1], ['LIV-009', 1]]],
        ['PED-2026-107', 'CLI-001', '2026-11-04', [['LIV-004', 1], ['LIV-012', 1]]],

        // CLI-002 (Clarice Lispector — Filosofia + Engenharia de Software)
        ['PED-2026-108', 'CLI-002', '2026-02-14', [['LIV-006', 1], ['LIV-011', 1]]],
        ['PED-2026-109', 'CLI-002', '2026-05-09', [['LIV-003', 1], ['LIV-006', 1]]],
        ['PED-2026-110', 'CLI-002', '2026-08-19', [['LIV-007', 1], ['LIV-011', 1]]],
        ['PED-2026-125', 'CLI-002', '2026-11-07', [['LIV-008', 1], ['LIV-006', 1]]],
        ['PED-2026-126', 'CLI-002', '2026-11-16', [['LIV-011', 2]]],

        // CLI-003 (Carlos Drummond de Andrade — Engenharia de Software + Obras Raras)
        ['PED-2026-111', 'CLI-003', '2026-03-08', [['LIV-003', 1], ['LIV-007', 1]]],
        ['PED-2026-112', 'CLI-003', '2026-04-26', [['LIV-008', 1], ['LIV-010', 1]]],
        ['PED-2026-113', 'CLI-003', '2026-06-14', [['LIV-007', 1], ['LIV-005', 1]]],
        ['PED-2026-127', 'CLI-003', '2026-08-05', [['LIV-003', 2]]],
        ['PED-2026-128', 'CLI-003', '2026-10-12', [['LIV-008', 1], ['LIV-007', 1]]],
        ['PED-2026-129', 'CLI-003', '2026-11-09', [['LIV-010', 1], ['LIV-003', 1]]],
        ['PED-2026-130', 'CLI-003', '2026-11-21', [['LIV-005', 1]]],

        // CLI-004 (Cecília Meireles — Filosofia + Literatura Brasileira)
        ['PED-2026-114', 'CLI-004', '2026-04-19', [['LIV-006', 1], ['LIV-011', 1]]],
        ['PED-2026-115', 'CLI-004', '2026-06-03', [['LIV-004', 1], ['LIV-001', 1]]],
        ['PED-2026-116', 'CLI-004', '2026-07-28', [['LIV-006', 1], ['LIV-009', 1]]],
        ['PED-2026-131', 'CLI-004', '2026-10-08', [['LIV-011', 1], ['LIV-004', 1]]],
        ['PED-2026-132', 'CLI-004', '2026-11-11', [['LIV-006', 1], ['LIV-012', 1]]],
        ['PED-2026-133', 'CLI-004', '2026-11-22', [['LIV-002', 1], ['LIV-011', 1]]],

        // CLI-005 (Graciliano Ramos — Engenharia de Software exclusiva)
        ['PED-2026-117', 'CLI-005', '2026-05-12', [['LIV-007', 1], ['LIV-008', 1]]],
        ['PED-2026-118', 'CLI-005', '2026-07-04', [['LIV-003', 2]]],
        ['PED-2026-119', 'CLI-005', '2026-08-24', [['LIV-007', 1], ['LIV-003', 1]]],
        ['PED-2026-134', 'CLI-005', '2026-10-17', [['LIV-008', 1], ['LIV-007', 1]]],
        ['PED-2026-135', 'CLI-005', '2026-11-18', [['LIV-003', 1], ['LIV-008', 1]]],

        // CLI-006 (Cora Coralina — Obras Raras + Clássicos Nacionais)
        ['PED-2026-120', 'CLI-006', '2026-06-22', [['LIV-010', 1], ['LIV-005', 1]]],
        ['PED-2026-121', 'CLI-006', '2026-08-14', [['LIV-005', 1], ['LIV-001', 1]]],
        ['PED-2026-122', 'CLI-006', '2026-10-25', [['LIV-010', 1], ['LIV-004', 1]]],
        ['PED-2026-123', 'CLI-006', '2026-11-19', [['LIV-005', 1], ['LIV-009', 1]]]
      ];

      return defs.map(([pedId, cliId, data, itensSpec]) => {
        const itens_pedido = itensSpec.map(([cod, qtd], idx) => {
          const liv = livrosByCod[cod];
          return {
            id: `it-${pedId.slice(-3)}-${idx + 1}`,
            pedido_id: pedId,
            livro_id: liv.id,
            titulo_livro: liv.titulo,
            autor: liv.autor,
            categoria: liv.categoria,
            quantidade: qtd,
            preco_unitario: liv.preco_venda,
            status_item: 'ENTREGUE'
          };
        });
        const subtotal = Number(itens_pedido.reduce((s, i) => s + i.preco_unitario * i.quantidade, 0).toFixed(2));
        const frete = subtotal >= 200 ? 0.00 : 15.00;
        const total = Number((subtotal + frete).toFixed(2));
        return {
          id: pedId,
          cliente_id: cliId,
          data,
          valor_subtotal: subtotal,
          valor_frete: frete,
          valor_desconto: 0.00,
          valor_total: total,
          status: 'ENTREGUE',
          clientes: clientesMap[cliId],
          itens_pedido,
          pagamentos_pedido: [{ id: `pag-${pedId.slice(-3)}-1`, forma_pagamento: 'CARTAO_CREDITO', valor: total, status: 'APROVADO' }]
        };
      });
    })()
  ];
}

class LocalStore {
  constructor() {
    this.dados = this.carregar();
  }

  carregar() {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const conteudo = fs.readFileSync(STORE_FILE, 'utf-8');
        const parsed = JSON.parse(conteudo);
        if (parsed && parsed.livros && parsed.estoque) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Erro ao carregar localStore.json, reinicializando:', e.message);
    }
    const inicial = {
      livros: LIVROS_INICIAIS,
      estoque: obterEstoquePadrao(),
      cupons: obterCuponsPadrao(),
      pedidos: obterPedidosPadrao(),
      trocas: [],
      notificacoes: [],
      institucional: DADOS_INSTITUCIONAIS_LIVRARIA
    };
    this.salvar(inicial);
    return inicial;
  }

  salvar(dados = this.dados) {
    try {
      fs.writeFileSync(STORE_FILE, JSON.stringify(dados, null, 2), 'utf-8');
    } catch (e) {
      console.error('Erro ao gravar localStore.json:', e.message);
    }
  }

  resetarParaDemonstracao() {
    const iaFeedbacksAtual = this.dados?.iaFeedbacks;
    const iaPreferenciasAtual = this.dados?.iaPreferencias;
    this.dados = {
      livros: LIVROS_INICIAIS,
      estoque: obterEstoquePadrao(),
      cupons: obterCuponsPadrao(),
      pedidos: obterPedidosPadrao(),
      trocas: [],
      notificacoes: [],
      institucional: DADOS_INSTITUCIONAIS_LIVRARIA,
      ...(iaFeedbacksAtual ? { iaFeedbacks: iaFeedbacksAtual } : {}),
      ...(iaPreferenciasAtual ? { iaPreferencias: iaPreferenciasAtual } : {})
    };
    this.salvar();
    return { ok: true, mensagem: 'Base local reinicializada para demonstracao com sucesso.' };
  }

  // Livros
  obterLivros(filtros = {}) {
    let lista = [...this.dados.livros];
    if (filtros.status) lista = lista.filter(l => l.status === filtros.status);
    return lista.map(liv => {
      const est = this.dados.estoque[liv.id] || { quantidade: 10, quantidade_bloqueada: 0, status: 'DISPONÍVEL' };
      return {
        ...liv,
        estoque: est,
        categorias: { nome: liv.categoria }
      };
    });
  }

  buscarLivroPorId(idOuCodigoOuIsbn) {
    const limpo = String(idOuCodigoOuIsbn || '').trim();
    const l = this.dados.livros.find(liv => liv.id === limpo || liv.codigo === limpo || liv.isbn === limpo);
    if (!l) return null;
    const est = this.dados.estoque[l.id] || { quantidade: 10, quantidade_bloqueada: 0, status: 'DISPONÍVEL' };
    return {
      ...l,
      estoque: est,
      categorias: { nome: l.categoria }
    };
  }

  // Estoque
  obterEstoqueCompleto() {
    return this.dados.livros.map(liv => {
      const est = this.dados.estoque[liv.id] || { quantidade: 0, quantidade_bloqueada: 0, status: 'ESGOTADO' };
      return {
        livro_id: liv.id,
        quantidade: est.quantidade,
        quantidade_bloqueada: est.quantidade_bloqueada,
        status: est.status,
        updated_at: new Date().toISOString(),
        livros: {
          id: liv.id,
          codigo: liv.codigo,
          titulo: liv.titulo,
          autor: liv.autor,
          isbn: liv.isbn,
          preco_venda: liv.preco_venda,
          status: liv.status,
          categorias: { nome: liv.categoria }
        }
      };
    });
  }

  atualizarEstoque(livroId, quantidade, status) {
    const l = this.buscarLivroPorId(livroId);
    if (!l) throw new Error('Livro nao encontrado no estoque');
    const atual = this.dados.estoque[l.id] || { quantidade: 0, quantidade_bloqueada: 0, status: 'DISPONÍVEL' };
    if (quantidade !== undefined) atual.quantidade = Number(quantidade);
    if (status) atual.status = status;
    this.dados.estoque[l.id] = atual;
    this.salvar();
    return atual;
  }

  darBaixaEstoque(itens) {
    for (const item of itens) {
      const l = this.buscarLivroPorId(item.livroId || item.livro_id);
      if (l) {
        const est = this.dados.estoque[l.id] || { quantidade: 10, quantidade_bloqueada: 0, status: 'DISPONÍVEL' };
        const qtdDesejada = Number(item.quantidade || 1);
        est.quantidade = Math.max(0, est.quantidade - qtdDesejada);
        if (est.quantidade <= 0) est.status = 'ESGOTADO';
        else if (est.quantidade <= 5) est.status = 'BAIXO_ESTOQUE';
        this.dados.estoque[l.id] = est;
      }
    }
    this.salvar();
  }

  devolverItensAoEstoque(itens) {
    for (const item of itens) {
      const l = this.buscarLivroPorId(item.livroId || item.livro_id);
      if (l) {
        const est = this.dados.estoque[l.id] || { quantidade: 0, quantidade_bloqueada: 0, status: 'DISPONÍVEL' };
        const qtd = Number(item.quantidade || 1);
        est.quantidade += qtd;
        if (est.quantidade > 5) est.status = 'DISPONÍVEL';
        else if (est.quantidade > 0) est.status = 'BAIXO_ESTOQUE';
        this.dados.estoque[l.id] = est;
      }
    }
    this.salvar();
  }

  // Cupons
  obterCupons(clienteId = null) {
    return this.dados.cupons.filter(c => {
      if (c.utilizado) return false;
      if (!clienteId) return true;
      return !c.cliente_id || c.cliente_id === clienteId || (clienteId === 'CLI-001' && c.cliente_id === 'b1010001-0000-0000-0000-000000000001');
    });
  }

  buscarCupom(codigo) {
    const cod = String(codigo || '').trim().toUpperCase();
    return this.dados.cupons.find(c => c.codigo.toUpperCase() === cod);
  }

  inserirCupom(cupom) {
    const novo = {
      id: cupom.id || ('cup-' + Date.now()),
      codigo: cupom.codigo.toUpperCase(),
      tipo: cupom.tipo || 'TROCA',
      valor: Number(cupom.valor),
      utilizado: false,
      data_validade: cupom.dataValidade || cupom.data_validade || '2026-12-31',
      cliente_id: cupom.clienteId || cupom.cliente_id || null,
      pedido_origem_id: cupom.pedidoOrigemId || cupom.pedido_origem_id || null
    };
    this.dados.cupons.push(novo);
    this.salvar();
    return novo;
  }

  marcarCupomUtilizado(codigo) {
    const c = this.buscarCupom(codigo);
    if (c) {
      c.utilizado = true;
      this.salvar();
    }
  }

  // Pedidos
  obterPedidos(filtros = {}) {
    let lista = [...this.dados.pedidos];
    if (filtros.clienteId) {
      lista = lista.filter(p => p.cliente_id === filtros.clienteId || p.clientes?.codigo === filtros.clienteId || p.clientes?.id === filtros.clienteId);
    }
    if (filtros.status) {
      lista = lista.filter(p => p.status === filtros.status);
    }
    return lista;
  }

  buscarPedidoPorId(id) {
    const limpo = String(id || '').trim();
    return this.dados.pedidos.find(p => p.id === limpo) || null;
  }

  inserirPedido(pedido) {
    this.dados.pedidos.unshift(pedido);
    this.salvar();
    return pedido;
  }

  atualizarStatusPedido(pedidoId, novoStatus) {
    const p = this.buscarPedidoPorId(pedidoId);
    if (!p) throw new Error('Pedido ' + pedidoId + ' nao encontrado');
    p.status = novoStatus;
    p.updated_at = new Date().toISOString();
    if (p.itens_pedido) {
      p.itens_pedido.forEach(it => {
        it.status_item = novoStatus;
      });
    }
    this.salvar();
    return p;
  }

  // Trocas
  obterTrocas() {
    return [...this.dados.trocas];
  }

  buscarTrocaPorId(id) {
    return this.dados.trocas.find(t => t.id === id) || null;
  }

  criarSolicitacaoTroca({ pedidoId, clienteId, itens, motivo, descricao, tipo = 'ITEM' }) {
    const pedido = this.buscarPedidoPorId(pedidoId);
    if (!pedido) throw new Error('Pedido ' + pedidoId + ' nao encontrado');

    // RN0041, RN0043: Somente pedidos com status ENTREGUE podem ter troca solicitada
    if (pedido.status !== 'ENTREGUE') {
      throw new Error('RN0041: Apenas pedidos com status ENTREGUE podem ter troca solicitada. O status atual deste pedido é: ' + pedido.status);
    }

    const trocaId = 'TRC-' + Date.now().toString(36).toUpperCase();
    let itensTrocaResolvidos = [];
    if (tipo === 'ITEM' && Array.isArray(itens) && itens.length > 0) {
      itensTrocaResolvidos = itens.map(reqItem => {
        const refId = reqItem.livro_id || reqItem.livroId;
        const itemPedido = (pedido.itens_pedido || []).find(ip => ip.livro_id === refId || ip.livroId === refId) || {};
        const maxQtd = Number(itemPedido.quantidade || reqItem.quantidade || 1);
        const qtdSolicitada = Math.min(maxQtd, Math.max(1, Number(reqItem.quantidade || 1)));
        return {
          livro_id: itemPedido.livro_id || refId,
          titulo_livro: itemPedido.titulo_livro || reqItem.titulo_livro || reqItem.titulo || 'Obra',
          quantidade: qtdSolicitada,
          preco_unitario: Number(itemPedido.preco_unitario || reqItem.preco_unitario || reqItem.precoUnitario || 45.90)
        };
      });
    } else {
      itensTrocaResolvidos = (pedido.itens_pedido || []).map(i => ({
        livro_id: i.livro_id,
        titulo_livro: i.titulo_livro,
        quantidade: Number(i.quantidade || 1),
        preco_unitario: Number(i.preco_unitario || 0)
      }));
    }

    const novaTroca = {
      id: trocaId,
      pedido_id: pedidoId,
      cliente_id: clienteId || pedido.cliente_id,
      tipo,
      motivo,
      descricao,
      status: 'EM TROCA', // RF0040 / RN0041
      created_at: new Date().toISOString(),
      clientes: pedido.clientes || { nome: 'Cliente', codigo: clienteId },
      pedidos: {
        id: pedido.id,
        data: pedido.data,
        valor_total: pedido.valor_total,
        status: 'EM TROCA'
      },
      itens_troca: itensTrocaResolvidos
    };

    this.dados.trocas.unshift(novaTroca);
    // Atualiza status do pedido para EM TROCA
    this.atualizarStatusPedido(pedidoId, 'EM TROCA');
    this.salvar();
    return novaTroca;
  }

  autorizarTroca(trocaId) {
    const troca = this.buscarTrocaPorId(trocaId);
    if (!troca) throw new Error('Solicitacao de troca ' + trocaId + ' nao encontrada');

    troca.status = 'TROCA AUTORIZADA'; // RF0041
    const codigoPostagem = 'PAC-REV-' + Math.floor(100000000 + Math.random() * 900000000);
    troca.codigo_postagem = codigoPostagem;
    troca.updated_at = new Date().toISOString();

    // Atualiza status do pedido
    this.atualizarStatusPedido(troca.pedido_id, 'TROCA AUTORIZADA');

    // RNF0046: Gerar notificacao ao cliente quando a troca for autorizada
    const notificacao = {
      id: 'notif-' + Date.now(),
      cliente_id: troca.cliente_id,
      pedido_id: troca.pedido_id,
      troca_id: trocaId,
      titulo: 'Troca Autorizada!',
      mensagem: 'Sua solicitação de troca para o Pedido #' + troca.pedido_id + ' foi AUTORIZADA! Utilize o código de logística reversa dos Correios: ' + codigoPostagem + '. Validade para postagem: 10 dias úteis.',
      codigo_postagem: codigoPostagem,
      lida: false,
      created_at: new Date().toISOString()
    };
    this.dados.notificacoes.unshift(notificacao);

    this.salvar();
    return { troca, notificacao, codigoPostagem };
  }

  negarTroca(trocaId, motivoNegacao = 'Solicitação fora da política de trocas após análise administrativa.') {
    const troca = this.buscarTrocaPorId(trocaId);
    if (!troca) throw new Error('Solicitacao de troca ' + trocaId + ' nao encontrada');

    troca.status = 'TROCA NEGADA';
    troca.motivo_negacao = motivoNegacao;
    troca.updated_at = new Date().toISOString();

    // Retorna o pedido para ENTREGUE (não gera cupom nem altera estoque)
    this.atualizarStatusPedido(troca.pedido_id, 'ENTREGUE');

    const notificacao = {
      id: 'notif-' + Date.now(),
      cliente_id: troca.cliente_id,
      pedido_id: troca.pedido_id,
      troca_id: trocaId,
      titulo: 'Solicitação de Troca Negada',
      mensagem: 'Sua solicitação de troca ' + trocaId + ' referente ao Pedido #' + troca.pedido_id + ' foi NEGADA pela equipe administrativa. Motivo: ' + motivoNegacao,
      lida: false,
      created_at: new Date().toISOString()
    };
    this.dados.notificacoes.unshift(notificacao);

    this.salvar();
    return { troca, notificacao };
  }

  confirmarRecebimentoTroca(trocaId) {
    const troca = this.buscarTrocaPorId(trocaId);
    if (!troca) throw new Error('Solicitacao de troca ' + trocaId + ' nao encontrada');

    // Atualiza troca e pedido para TROCADO (RF0043, RN0042)
    troca.status = 'TROCADO';
    troca.updated_at = new Date().toISOString();
    this.atualizarStatusPedido(troca.pedido_id, 'TROCADO');

    // RF0054: Realizar a reentrada dos itens trocados no estoque
    const itens = troca.itens_troca || [];
    this.devolverItensAoEstoque(itens);

    // RF0044: Gerar cupom de troca ao confirmar o recebimento dos itens e disponibilizá-lo ao cliente
    const valorTroca = itens.reduce((soma, i) => soma + (Number(i.preco_unitario || i.precoUnitario || 0) * Number(i.quantidade || 1)), 0);
    const codigoCupom = 'TR-' + new Date().getFullYear() + '-' + Date.now().toString(36).toUpperCase();

    const cupomGerado = this.inserirCupom({
      codigo: codigoCupom,
      tipo: 'TROCA',
      valor: valorTroca > 0 ? valorTroca : 45.90,
      clienteId: troca.cliente_id,
      pedidoOrigemId: troca.pedido_id
    });

    troca.cupom_gerado = cupomGerado;
    this.salvar();

    return { troca, cupomGerado, itensReentrados: itens.length };
  }

  // Notificacoes
  obterNotificacoes(clienteId = null) {
    if (!clienteId) return [...this.dados.notificacoes];
    return this.dados.notificacoes.filter(n => n.cliente_id === clienteId || (clienteId === 'CLI-001' && (!n.cliente_id || n.cliente_id === 'CLI-001' || n.cliente_id === 'b1010001-0000-0000-0000-000000000001')));
  }
}

export const localStore = new LocalStore();
export default localStore;
