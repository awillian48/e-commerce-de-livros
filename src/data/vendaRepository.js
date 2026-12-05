import supabase, { isSupabaseConfigured } from './supabaseClient.js';
import { registrarLogs } from './logRepository.js';
import { extrairCodigoLivroLegado } from './livroRepository.js';
import localStore from './localStore.js';

const ehUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v ?? ''));
const comTimeout = (promise, ms = 5000) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Supabase')), ms))
  ]);

function calcularStatusEstoque(qtd, minimo = 5) {
  const n = Number(qtd || 0);
  if (n <= 0) return 'ESGOTADO';
  if (n < Number(minimo || 5)) return 'BAIXO_ESTOQUE';
  return 'DISPONÍVEL';
}

async function resolverClienteUuid(clienteRef) {
  if (!clienteRef) return null;
  const ref = String(clienteRef).trim();
  if (ehUuid(ref)) return ref;
  const { data, error } = await comTimeout(
    supabase.from('clientes').select('id').eq('codigo', ref).maybeSingle()
  );
  if (error || !data) return null;
  return data.id;
}

function normalizarPedidoSupabase(p) {
  if (!p) return null;
  const itens = (p.itens_pedido || []).map(it => ({
    ...it,
    categoria: it.livros?.categorias?.nome || it.categoria || 'Literatura Brasileira'
  }));
  return {
    ...p,
    cliente_uuid: p.cliente_id,
    cliente_id: p.clientes?.codigo || p.cliente_id,
    itens_pedido: itens,
    pagamentos_pedido: p.pagamentos_pedido || []
  };
}

function normalizarTrocaSupabase(t) {
  if (!t) return null;
  const itens = (t.itens_troca || []).map(it => ({
    ...it,
    titulo_livro: it.titulo_livro || it.livros?.titulo || 'Obra do acervo',
    preco_unitario: Number(it.preco_unitario ?? it.livros?.preco_venda ?? 0)
  }));
  return {
    ...t,
    uuid: t.id,
    id: t.codigo || t.id,
    codigo: t.codigo || t.id,
    cliente_uuid: t.cliente_id,
    cliente_id: t.clientes?.codigo || t.cliente_id,
    itens_troca: itens,
    cupom_gerado: t.cupons || null
  };
}

async function buscarTrocaSupabase(trocaId) {
  const ref = String(trocaId || '').trim();
  const coluna = ehUuid(ref) ? 'id' : 'codigo';
  const { data, error } = await comTimeout(
    supabase
      .from('solicitacoes_troca')
      .select('*, clientes(id, codigo, nome), pedidos(id, data, valor_total, status, itens_pedido(*)), itens_troca(*, livros(id, titulo, preco_venda)), cupons:cupom_gerado_id(id, codigo, valor, tipo, utilizado)')
      .eq(coluna, ref)
      .maybeSingle()
  );
  if (error) throw new Error('Erro ao buscar troca no Supabase: ' + error.message);
  return data;
}

async function criarNotificacaoSupabase(clienteUuid, titulo, mensagem) {
  if (!clienteUuid) return null;
  const { data, error } = await supabase
    .from('notificacoes')
    .insert({
      cliente_id: clienteUuid,
      titulo,
      mensagem,
      lida: false
    })
    .select()
    .single();
  if (error) {
    console.warn('[SUPABASE] Erro ao gravar notificacao:', error.message);
    return null;
  }
  return data;
}

/**
 * RF0033 / RF0038: Listagem de Pedidos com itens, categorias e pagamentos
 */
export async function listarPedidos(filtros = {}) {
  if (isSupabaseConfigured()) {
    try {
      let clienteUuid = null;
      if (filtros.clienteId) {
        clienteUuid = await resolverClienteUuid(filtros.clienteId);
        if (!clienteUuid) return [];
      }

      let query = supabase
        .from('pedidos')
        .select('*, clientes(id, codigo, nome, cpf, email), itens_pedido(*, livros(categorias(nome))), pagamentos_pedido(*)');

      if (clienteUuid) query = query.eq('cliente_id', clienteUuid);
      if (filtros.status) query = query.eq('status', filtros.status);
      if (filtros.dataInicio) query = query.gte('data', filtros.dataInicio);
      if (filtros.dataFim) query = query.lte('data', filtros.dataFim);

      const { data, error } = await comTimeout(
        query.order('data', { ascending: false }).order('created_at', { ascending: false })
      );
      if (error) throw error;
      return (data || []).map(normalizarPedidoSupabase);
    } catch (err) {
      console.warn('[SUPABASE] Erro em listarPedidos, usando localStore:', err.message);
    }
  }
  return localStore.obterPedidos(filtros);
}

/**
 * RF0055 / RNF0011: Consulta otimizada para BI (<= 1s) direto no PostgreSQL
 */
export async function listarPedidosParaAnalise(dataInicio, dataFim) {
  if (isSupabaseConfigured()) {
    try {
      const [resEntregues, resIgnorados] = await comTimeout(
        Promise.all([
          supabase
            .from('pedidos')
            .select('id, data, status, itens_pedido(livro_id, quantidade, preco_unitario, livros(categorias(nome)))')
            .eq('status', 'ENTREGUE')
            .gte('data', dataInicio)
            .lte('data', dataFim),
          supabase
            .from('pedidos')
            .select('id', { count: 'exact', head: true })
            .neq('status', 'ENTREGUE')
        ])
      );
      if (resEntregues.error) throw resEntregues.error;
      return {
        pedidosEntregues: (resEntregues.data || []).map(p => ({
          ...p,
          itens_pedido: (p.itens_pedido || []).map(it => ({
            ...it,
            categoria: it.livros?.categorias?.nome || 'Literatura Brasileira'
          }))
        })),
        pedidosIgnoradosNaoEntregues: Number(resIgnorados.count || 0),
        fonte: 'supabase'
      };
    } catch (err) {
      console.warn('[SUPABASE] Erro em listarPedidosParaAnalise, usando localStore:', err.message);
    }
  }

  const todos = localStore.obterPedidos();
  return {
    pedidosEntregues: todos.filter(p => {
      const st = (p.status || '').toUpperCase().trim();
      const dt = String(p.data || '');
      return st === 'ENTREGUE' && dt >= dataInicio && dt <= dataFim;
    }),
    pedidosIgnoradosNaoEntregues: todos.filter(p => (p.status || '').toUpperCase() !== 'ENTREGUE').length,
    fonte: 'localStore'
  };
}

export async function buscarPedidoPorId(id) {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await comTimeout(
        supabase
          .from('pedidos')
          .select('*, clientes(id, codigo, nome, cpf, email), itens_pedido(*, livros(codigo, titulo, categorias(nome))), pagamentos_pedido(*)')
          .eq('id', id)
          .maybeSingle()
      );
      if (error) throw error;
      return data ? normalizarPedidoSupabase(data) : null;
    } catch (err) {
      console.warn('[SUPABASE] Erro em buscarPedidoPorId:', err.message);
    }
  }
  return localStore.buscarPedidoPorId(id);
}

/**
 * RN0038, RN0039, RN0040: Atualizacao de Status de Pedido
 * APROVADA -> EM TRANSPORTE (RF0038, RN0039) -> ENTREGUE (RF0039, RN0040)
 */
export async function atualizarStatusPedido(id, novoStatus) {
  const statusFinal = String(novoStatus || '').trim().toUpperCase();
  if (isSupabaseConfigured()) {
    const agora = new Date().toISOString();
    const { data, error } = await comTimeout(
      supabase
        .from('pedidos')
        .update({ status: statusFinal, updated_at: agora })
        .eq('id', id)
        .select('*, clientes(id, codigo, nome, cpf, email), itens_pedido(*, livros(categorias(nome))), pagamentos_pedido(*)')
        .maybeSingle()
    );
    if (error) throw new Error('Falha ao atualizar status do pedido no Supabase: ' + error.message);
    if (!data) throw new Error('Pedido ' + id + ' não encontrado.');

    await supabase
      .from('itens_pedido')
      .update({ status_item: statusFinal })
      .eq('pedido_id', id);

    await registrarLogs([{
      usuario: 'ADMIN',
      operacao: 'ALTERACAO_STATUS_PEDIDO',
      entidade: 'pedidos',
      registro_id: id,
      detalhes: { status: statusFinal }
    }]);

    try { localStore.atualizarStatusPedido(id, statusFinal); } catch (_) {}
    return normalizarPedidoSupabase(data);
  }
  return localStore.atualizarStatusPedido(id, statusFinal);
}

/**
 * RF0037, RN0033, RN0035, RN0036, RF0044: Gestao de Cupons
 */
export async function listarCupons(clienteId = null) {
  if (isSupabaseConfigured()) {
    try {
      let query = supabase.from('cupons').select('*').eq('utilizado', false);
      if (clienteId) {
        const clienteUuid = await resolverClienteUuid(clienteId);
        if (clienteUuid) {
          query = query.or(`cliente_id.is.null,cliente_id.eq.${clienteUuid}`);
        } else {
          query = query.is('cliente_id', null);
        }
      }
      const { data, error } = await comTimeout(query.order('valor', { ascending: false }));
      if (error) throw error;
      return data || [];
    } catch (err) {
      console.warn('[SUPABASE] Erro em listarCupons, usando localStore:', err.message);
    }
  }
  return localStore.obterCupons(clienteId);
}

export async function validarCupom(codigo) {
  const cod = String(codigo || '').trim().toUpperCase();
  if (!cod) return { valido: false, mensagem: 'Informe o código do cupom.' };

  let cupom = null;
  if (isSupabaseConfigured()) {
    const { data, error } = await comTimeout(
      supabase.from('cupons').select('*').eq('codigo', cod).maybeSingle()
    );
    if (error) throw new Error('Erro ao validar cupom no Supabase: ' + error.message);
    cupom = data;
  } else {
    cupom = localStore.buscarCupom(cod);
  }

  if (!cupom) return { valido: false, mensagem: 'Cupom inexistente.' };
  if (cupom.utilizado) return { valido: false, mensagem: 'Este cupom já foi utilizado.' };
  const hoje = new Date().toLocaleDateString('sv-SE');
  if (cupom.data_validade && String(cupom.data_validade) < hoje) {
    return { valido: false, mensagem: 'Cupom com validade expirada.' };
  }
  return { valido: true, cupom };
}

/**
 * RF0040, RF0041, RF0042, RF0043, RF0044, RN0041, RN0042, RN0043, RNF0046: Gestao de Trocas
 */
export async function listarTrocas() {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await comTimeout(
        supabase
          .from('solicitacoes_troca')
          .select('*, clientes(id, codigo, nome), pedidos(id, data, valor_total, status), itens_troca(*, livros(id, titulo, preco_venda)), cupons:cupom_gerado_id(id, codigo, valor, tipo, utilizado)')
          .order('created_at', { ascending: false })
      );
      if (error) throw error;
      return (data || []).map(normalizarTrocaSupabase);
    } catch (err) {
      console.warn('[SUPABASE] Erro em listarTrocas, usando localStore:', err.message);
    }
  }
  return localStore.obterTrocas();
}

/**
 * RF0040, RN0041, RN0043: Cliente solicita troca parcial (item/qtd) ou da compra inteira.
 * Apenas para pedidos com status ENTREGUE!
 */
export async function solicitarTroca({ pedidoId, clienteId, itens, motivo, descricao, tipo = 'ITEM' }) {
  if (!isSupabaseConfigured()) {
    return localStore.criarSolicitacaoTroca({ pedidoId, clienteId, itens, motivo, descricao, tipo });
  }

  const pedido = await buscarPedidoPorId(pedidoId);
  if (!pedido) {
    throw new Error(`Pedido ${pedidoId} não encontrado.`);
  }

  const statusAtual = String(pedido.status || '').toUpperCase().trim();
  if (statusAtual !== 'ENTREGUE') {
    throw new Error(
      `RN0041: Apenas pedidos com status ENTREGUE podem ter troca solicitada. Status atual do pedido #${pedidoId}: ${pedido.status}.`
    );
  }

  const tipoFinal = String(tipo || 'ITEM').toUpperCase() === 'TOTAL' ? 'TOTAL' : 'ITEM';
  const itensDoPedido = pedido.itens_pedido || [];
  let itensSelecionados = [];

  if (tipoFinal === 'TOTAL' || !Array.isArray(itens) || itens.length === 0) {
    itensSelecionados = itensDoPedido.map(it => ({
      item_pedido_id: ehUuid(it.id) ? it.id : null,
      livro_id: ehUuid(it.livro_id) ? it.livro_id : null,
      titulo_livro: it.titulo_livro,
      preco_unitario: Number(it.preco_unitario || 0),
      quantidade: Number(it.quantidade || 1),
      retornar_ao_estoque: true
    }));
  } else {
    for (const reqItem of itens) {
      const refLiv = String(reqItem.livro_id || reqItem.livroId || '').trim();
      const codLegado = extrairCodigoLivroLegado(refLiv);
      const itPedido = itensDoPedido.find(it =>
        String(it.livro_id) === refLiv ||
        String(it.id) === String(reqItem.item_pedido_id || '') ||
        (codLegado && String(it.livros?.codigo || '').toUpperCase() === codLegado) ||
        (reqItem.titulo_livro && String(it.titulo_livro).toLowerCase() === String(reqItem.titulo_livro).toLowerCase())
      );

      if (!itPedido) {
        throw new Error(`Item informado (${reqItem.titulo_livro || refLiv}) não pertence ao pedido #${pedidoId}.`);
      }
      const qtdMax = Number(itPedido.quantidade || 1);
      const qtdPedida = Math.max(1, parseInt(reqItem.quantidade ?? 1, 10) || 1);
      if (qtdPedida > qtdMax) {
        throw new Error(`Quantidade para troca (${qtdPedida}) excede a quantidade comprada (${qtdMax}) de ${itPedido.titulo_livro}.`);
      }

      itensSelecionados.push({
        item_pedido_id: ehUuid(itPedido.id) ? itPedido.id : null,
        livro_id: ehUuid(itPedido.livro_id) ? itPedido.livro_id : null,
        titulo_livro: itPedido.titulo_livro,
        preco_unitario: Number(itPedido.preco_unitario || 0),
        quantidade: qtdPedida,
        retornar_ao_estoque: true
      });
    }
  }

  const codigoTroca = 'TRC-' + new Date().getFullYear() + '-' + String(Date.now()).slice(-6);
  const clienteUuid = pedido.cliente_uuid || (await resolverClienteUuid(clienteId));
  const trocarTodos = tipoFinal === 'TOTAL';

  const { data: trocaCriada, error: errTroca } = await supabase
    .from('solicitacoes_troca')
    .insert({
      codigo: codigoTroca,
      pedido_id: pedidoId,
      cliente_id: clienteUuid,
      status: 'EM TROCA',
      trocar_todos: trocarTodos,
      tipo: tipoFinal,
      motivo: String(motivo).trim(),
      descricao: descricao ? String(descricao).trim() : null
    })
    .select()
    .single();
  if (errTroca) throw new Error('Falha ao registrar solicitação de troca no Supabase: ' + errTroca.message);

  if (itensSelecionados.length > 0) {
    const { error: errIt } = await supabase
      .from('itens_troca')
      .insert(
        itensSelecionados.map(it => ({
          solicitacao_troca_id: trocaCriada.id,
          item_pedido_id: it.item_pedido_id,
          livro_id: it.livro_id,
          titulo_livro: it.titulo_livro,
          preco_unitario: it.preco_unitario,
          quantidade: it.quantidade,
          retornar_ao_estoque: true
        }))
      );
    if (errIt) throw new Error('Falha ao registrar itens da troca no Supabase: ' + errIt.message);
  }

  // Atualiza status do pedido para EM TROCA
  await supabase
    .from('pedidos')
    .update({ status: 'EM TROCA', updated_at: new Date().toISOString() })
    .eq('id', pedidoId);

  if (trocarTodos) {
    await supabase.from('itens_pedido').update({ status_item: 'EM TROCA' }).eq('pedido_id', pedidoId);
  } else {
    const idsItens = itensSelecionados.map(i => i.item_pedido_id).filter(Boolean);
    if (idsItens.length > 0) {
      await supabase.from('itens_pedido').update({ status_item: 'EM TROCA' }).in('id', idsItens);
    }
  }

  const resumoItens = itensSelecionados.map(i => `${i.quantidade}x ${i.titulo_livro}`).join(', ');
  await criarNotificacaoSupabase(
    clienteUuid,
    `Solicitação de Troca ${codigoTroca} Recebida`,
    `Sua solicitação de troca para o pedido #${pedidoId} (${resumoItens}) foi registrada com status EM TROCA e aguarda análise do administrador (RF0040).`
  );

  await registrarLogs([{
    usuario: pedido.cliente_id || 'CLIENTE',
    operacao: 'SOLICITACAO_TROCA',
    entidade: 'solicitacoes_troca',
    registro_id: codigoTroca,
    detalhes: { pedidoId, tipo: tipoFinal, motivo, itens: itensSelecionados.map(i => ({ titulo: i.titulo_livro, qtd: i.quantidade })) }
  }]);

  const completa = await buscarTrocaSupabase(trocaCriada.id);
  return normalizarTrocaSupabase(completa);
}

/**
 * RF0041, RNF0046: Administrador autoriza a troca e gera notificacao com postagem reversa
 */
export async function autorizarTroca(trocaId) {
  if (!isSupabaseConfigured()) {
    return localStore.autorizarTroca(trocaId);
  }

  const troca = await buscarTrocaSupabase(trocaId);
  if (!troca) throw new Error(`Solicitação de troca ${trocaId} não encontrada.`);

  const codigoPostagem = 'PAC-REV-' + String(Date.now()).slice(-6);
  const agora = new Date().toISOString();

  const { error: errUpd } = await supabase
    .from('solicitacoes_troca')
    .update({
      status: 'TROCA AUTORIZADA',
      codigo_postagem: codigoPostagem,
      updated_at: agora
    })
    .eq('id', troca.id);
  if (errUpd) throw new Error('Falha ao autorizar troca no Supabase: ' + errUpd.message);

  await supabase
    .from('pedidos')
    .update({ status: 'TROCA AUTORIZADA', updated_at: agora })
    .eq('id', troca.pedido_id);

  const notificacao = await criarNotificacaoSupabase(
    troca.cliente_id,
    `Troca Autorizada — Pedido #${troca.pedido_id}`,
    `Sua troca (${troca.codigo}) foi AUTORIZADA! Utilize o código de postagem reversa ${codigoPostagem} nos Correios para envio sem custo (RNF0046).`
  );

  await registrarLogs([{
    usuario: 'ADMIN',
    operacao: 'AUTORIZACAO_TROCA',
    entidade: 'solicitacoes_troca',
    registro_id: troca.codigo,
    detalhes: { pedidoId: troca.pedido_id, codigoPostagem }
  }]);

  const atualizada = await buscarTrocaSupabase(troca.id);
  return { troca: normalizarTrocaSupabase(atualizada), codigoPostagem, notificacao };
}

/**
 * Administrador nega a solicitacao de troca com justificativa e retorna pedido a ENTREGUE
 */
export async function negarTroca(trocaId, motivo) {
  if (!isSupabaseConfigured()) {
    return localStore.negarTroca(trocaId, motivo);
  }

  const troca = await buscarTrocaSupabase(trocaId);
  if (!troca) throw new Error(`Solicitação de troca ${trocaId} não encontrada.`);

  const motivoTexto = String(motivo || 'Solicitação negada após análise administrativa.').trim();
  const agora = new Date().toISOString();

  const { error: errUpd } = await supabase
    .from('solicitacoes_troca')
    .update({
      status: 'TROCA NEGADA',
      motivo_negacao: motivoTexto,
      updated_at: agora
    })
    .eq('id', troca.id);
  if (errUpd) throw new Error('Falha ao negar troca no Supabase: ' + errUpd.message);

  // Restaura o pedido para ENTREGUE para que o cliente possa consultar ou abrir nova solicitacao
  await supabase
    .from('pedidos')
    .update({ status: 'ENTREGUE', updated_at: agora })
    .eq('id', troca.pedido_id);

  await supabase
    .from('itens_pedido')
    .update({ status_item: 'ENTREGUE' })
    .eq('pedido_id', troca.pedido_id);

  const notificacao = await criarNotificacaoSupabase(
    troca.cliente_id,
    `Solicitação de Troca Negada — Pedido #${troca.pedido_id}`,
    `Sua solicitação de troca (${troca.codigo}) foi NEGADA. Justificativa: ${motivoTexto} O pedido permanece como ENTREGUE.`
  );

  await registrarLogs([{
    usuario: 'ADMIN',
    operacao: 'NEGACAO_TROCA',
    entidade: 'solicitacoes_troca',
    registro_id: troca.codigo,
    detalhes: { pedidoId: troca.pedido_id, motivo: motivoTexto }
  }]);

  const atualizada = await buscarTrocaSupabase(troca.id);
  return { troca: normalizarTrocaSupabase(atualizada), motivo: motivoTexto, notificacao };
}

/**
 * RF0043, RN0042, RF0044, RF0054: Confirmar recebimento, reentrar estoque exato e emitir cupom proporcional
 */
export async function confirmarRecebimentoTroca(trocaId) {
  if (!isSupabaseConfigured()) {
    return localStore.confirmarRecebimentoTroca(trocaId);
  }

  const troca = await buscarTrocaSupabase(trocaId);
  if (!troca) throw new Error(`Solicitação de troca ${trocaId} não encontrada.`);

  // Evita duplicidade caso ja tenha sido confirmada
  if (String(troca.status).toUpperCase() === 'TROCADO' && troca.cupons) {
    return { troca: normalizarTrocaSupabase(troca), cupomGerado: troca.cupons };
  }

  const itensTroca = (troca.itens_troca && troca.itens_troca.length > 0)
    ? troca.itens_troca.map(it => ({
        livro_id: it.livro_id,
        item_pedido_id: it.item_pedido_id,
        titulo_livro: it.titulo_livro || it.livros?.titulo || 'Obra',
        preco_unitario: Number(it.preco_unitario ?? it.livros?.preco_venda ?? 0),
        quantidade: Number(it.quantidade || 1),
        retornar_ao_estoque: it.retornar_ao_estoque !== false
      }))
    : (troca.pedidos?.itens_pedido || []).map(it => ({
        livro_id: it.livro_id,
        item_pedido_id: it.id,
        titulo_livro: it.titulo_livro,
        preco_unitario: Number(it.preco_unitario || 0),
        quantidade: Number(it.quantidade || 1),
        retornar_ao_estoque: true
      }));

  let totalCentavos = 0;
  let itensReentrados = 0;
  for (const it of itensTroca) {
    const qtdItem = Number(it.quantidade || 1);
    totalCentavos += Math.round(Number(it.preco_unitario || 0) * 100) * qtdItem;

    // RF0054: Reentrada exata no estoque real do Supabase
    if (it.retornar_ao_estoque && it.livro_id) {
      const { data: estAtual } = await supabase
        .from('estoque')
        .select('quantidade, estoque_minimo')
        .eq('livro_id', it.livro_id)
        .maybeSingle();

      if (estAtual) {
        const novaQtd = Number(estAtual.quantidade || 0) + qtdItem;
        const novoSt = calcularStatusEstoque(novaQtd, estAtual.estoque_minimo);
        await supabase
          .from('estoque')
          .update({ quantidade: novaQtd, status: novoSt, updated_at: new Date().toISOString() })
          .eq('livro_id', it.livro_id);
        itensReentrados += qtdItem;
      }
    }
  }

  const valorCupom = Math.max(0.01, Number((totalCentavos / 100).toFixed(2)));
  const codigoCupom = 'TR-' + new Date().getFullYear() + '-' + Date.now().toString(36).toUpperCase().slice(-5);

  // RF0044: Emissao real do cupom de troca vinculado ao cliente
  const { data: cupomGerado, error: errCup } = await supabase
    .from('cupons')
    .insert({
      codigo: codigoCupom,
      tipo: 'TROCA',
      valor: valorCupom,
      cliente_id: troca.cliente_id,
      utilizado: false,
      pedido_origem_id: troca.pedido_id,
      data_validade: '2026-12-31'
    })
    .select()
    .single();
  if (errCup) throw new Error('Falha ao emitir cupom de troca no Supabase: ' + errCup.message);

  const agora = new Date().toISOString();
  await supabase
    .from('solicitacoes_troca')
    .update({
      status: 'TROCADO',
      cupom_gerado_id: cupomGerado.id,
      updated_at: agora
    })
    .eq('id', troca.id);

  await supabase
    .from('pedidos')
    .update({ status: 'TROCADO', updated_at: agora })
    .eq('id', troca.pedido_id);

  const idsItens = itensTroca.map(i => i.item_pedido_id).filter(Boolean);
  if (troca.trocar_todos || idsItens.length === 0) {
    await supabase.from('itens_pedido').update({ status_item: 'TROCADO' }).eq('pedido_id', troca.pedido_id);
  } else {
    await supabase.from('itens_pedido').update({ status_item: 'TROCADO' }).in('id', idsItens);
  }

  const notificacao = await criarNotificacaoSupabase(
    troca.cliente_id,
    `Cupom de Troca Emitido — ${codigoCupom}`,
    `Recebimento da troca ${troca.codigo} (pedido #${troca.pedido_id}) confirmado! Estoque reentrado (RF0054) e cupom ${codigoCupom} no valor de R$ ${valorCupom.toFixed(2).replace('.', ',')} liberado para sua próxima compra (RF0044).`
  );

  await registrarLogs([{
    usuario: 'ADMIN',
    operacao: 'CONFIRMACAO_RECEBIMENTO_TROCA',
    entidade: 'solicitacoes_troca',
    registro_id: troca.codigo,
    detalhes: {
      pedidoId: troca.pedido_id,
      cupomGerado: codigoCupom,
      valorCupom,
      itensReentrados: itensTroca.map(i => ({ titulo: i.titulo_livro, qtd: i.quantidade }))
    }
  }]);

  const atualizada = await buscarTrocaSupabase(troca.id);
  return { troca: normalizarTrocaSupabase(atualizada), cupomGerado, notificacao, itensReentrados };
}

export async function atualizarStatusTroca(trocaId, novoStatus) {
  const st = (novoStatus || '').toUpperCase();
  if (st === 'TROCA AUTORIZADA' || st === 'AUTORIZADA') {
    return (await autorizarTroca(trocaId)).troca;
  }
  if (st === 'TROCADO' || st === 'ITENS RECEBIDOS') {
    return (await confirmarRecebimentoTroca(trocaId)).troca;
  }
  if (st === 'TROCA NEGADA' || st === 'RECUSADA' || st === 'TROCA RECUSADA') {
    return (await negarTroca(trocaId)).troca;
  }
  if (isSupabaseConfigured()) {
    const troca = await buscarTrocaSupabase(trocaId);
    if (!troca) throw new Error('Troca ' + trocaId + ' não encontrada');
    await supabase
      .from('solicitacoes_troca')
      .update({ status: st, updated_at: new Date().toISOString() })
      .eq('id', troca.id);
    return normalizarTrocaSupabase(await buscarTrocaSupabase(troca.id));
  }
  const t = localStore.buscarTrocaPorId(trocaId);
  if (t) {
    t.status = novoStatus;
    localStore.salvar();
    return t;
  }
  throw new Error('Troca ' + trocaId + ' não encontrada');
}

/**
 * RNF0046: Notificacoes do Cliente
 */
export async function listarNotificacoes(clienteId = null) {
  if (isSupabaseConfigured()) {
    try {
      let query = supabase
        .from('notificacoes')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(25);

      if (clienteId) {
        const clienteUuid = await resolverClienteUuid(clienteId);
        if (!clienteUuid) return [];
        query = query.eq('cliente_id', clienteUuid);
      }

      const { data, error } = await comTimeout(query);
      if (error) throw error;
      return data || [];
    } catch (err) {
      console.warn('[SUPABASE] Erro em listarNotificacoes, usando localStore:', err.message);
    }
  }
  return localStore.obterNotificacoes(clienteId);
}

/**
 * BI / Analise
 */
export async function obterDadosAnaliseBI() {
  const pedidos = await listarPedidos();
  return pedidos.filter(p => ['ENTREGUE', 'EM TRANSPORTE', 'APROVADA', 'TROCADO'].includes(p.status));
}
