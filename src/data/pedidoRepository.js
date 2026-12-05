import supabase, { isSupabaseConfigured } from './supabaseClient.js';
import { registrarLogs } from './logRepository.js';
import * as R from '../domain/regrasPedido.js';
import localStore from './localStore.js';
import {
  listarTodosClientes,
  listarTodosClientesLocal,
  salvarTodosClientesLocal
} from './clienteRepository.js';
import { extrairCodigoLivroLegado } from './livroRepository.js';

const { ErroNegocio } = R;

const hojeLocal = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD
const ehUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v ?? ''));

function calcularStatusEstoque(qtd, minimo = 5) {
  const n = Number(qtd || 0);
  if (n <= 0) return 'ESGOTADO';
  if (n < Number(minimo || 5)) return 'BAIXO_ESTOQUE';
  return 'DISPONÍVEL';
}

function consolidarItens(entrada) {
  if (!Array.isArray(entrada) || entrada.length === 0) {
    throw new ErroNegocio('O carrinho está vazio.', ['Adicione ao menos um livro ao carrinho.']);
  }
  const mapa = new Map();
  for (const item of entrada) {
    const quantidade = Number(item?.quantidade);
    const idRef = item?.livroId || item?.id || item?.codigo;
    const ehValido = Boolean(idRef);
    if (!ehValido || !Number.isInteger(quantidade) || quantidade < 1) {
      throw new ErroNegocio('Item de carrinho inválido.', [
        'Cada item deve informar o livroId e uma quantidade inteira maior ou igual a 1.'
      ]);
    }
    mapa.set(idRef, (mapa.get(idRef) || 0) + quantidade);
  }
  return [...mapa.entries()].map(([livroId, quantidade]) => ({ livroId, quantidade }));
}

function extrairRegistroEstoque(estRaw) {
  if (Array.isArray(estRaw)) return estRaw[0] || { quantidade: 0, quantidade_bloqueada: 0, estoque_minimo: 5, status: 'ESGOTADO' };
  return estRaw || { quantidade: 0, quantidade_bloqueada: 0, estoque_minimo: 5, status: 'ESGOTADO' };
}

// ---------------------------------------------------------------------------
// RF0031 / RF0032 / RN0031 — Validacao dos itens do carrinho contra o estoque
// ---------------------------------------------------------------------------
export async function validarItens(entrada) {
  const itens = consolidarItens(entrada);

  if (isSupabaseConfigured()) {
    const { data: catalogo, error } = await Promise.race([
      supabase
        .from('livros')
        .select('id, codigo, titulo, autor, capa_url, preco_venda, peso_kg, status, categorias(nome), estoque(quantidade, quantidade_bloqueada, estoque_minimo, status)'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Supabase')), 5000))
    ]);

    if (!error && Array.isArray(catalogo)) {
      const porId = new Map(catalogo.map(l => [String(l.id).toLowerCase(), l]));
      const porCod = new Map(catalogo.map(l => [String(l.codigo).toUpperCase(), l]));

      const resultado = itens.map(({ livroId, quantidade }) => {
        const ref = String(livroId || '').trim();
        const codLegado = extrairCodigoLivroLegado(ref);
        const livro = porId.get(ref.toLowerCase()) || (codLegado ? porCod.get(codLegado) : null) || porCod.get(ref.toUpperCase());

        if (!livro) {
          return { livroId, quantidade, ok: false, titulo: null, disponivel: 0, mensagem: 'Livro não encontrado no acervo.' };
        }
        const est = extrairRegistroEstoque(livro.estoque);
        const disponivel = Math.max(0, Number(est.quantidade || 0) - Number(est.quantidade_bloqueada || 0));
        const base = {
          livroId: livro.id,
          codigo: livro.codigo,
          titulo: livro.titulo,
          autor: livro.autor,
          categoria: livro.categorias?.nome || 'Literatura Brasileira',
          capa: livro.capa_url,
          precoUnitario: Number(livro.preco_venda),
          pesoKg: Number(livro.peso_kg ?? 0.45),
          quantidade,
          disponivel,
          estoqueAtual: Number(est.quantidade || 0),
          estoqueMinimo: Number(est.estoque_minimo ?? 5)
        };
        if (livro.status !== 'ATIVO' || disponivel <= 0) {
          return { ...base, ok: false, mensagem: 'Livro indisponível em estoque (RN0031).' };
        }
        if (quantidade > disponivel) {
          return {
            ...base,
            ok: false,
            mensagem: 'Quantidade solicitada (' + quantidade + ') superior ao estoque disponível (' + disponivel + ') (RN0031).'
          };
        }
        return { ...base, ok: true, mensagem: 'Disponível.' };
      });

      return { ok: resultado.every((i) => i.ok), itens: resultado };
    }
  }

  // Fallback localStore
  const resultado = itens.map(({ livroId, quantidade }) => {
    const livro = localStore.buscarLivroPorId(livroId);
    if (!livro) {
      return { livroId, quantidade, ok: false, titulo: null, disponivel: 0, mensagem: 'Livro não encontrado no acervo.' };
    }
    const est = localStore.dados.estoque[livro.id] || { quantidade: 0, quantidade_bloqueada: 0, status: 'DISPONÍVEL' };
    const disponivel = Math.max(0, Number(est.quantidade) - Number(est.quantidade_bloqueada || 0));
    const base = {
      livroId: livro.id,
      codigo: livro.codigo,
      titulo: livro.titulo,
      autor: livro.autor,
      capa: livro.capa_url,
      precoUnitario: Number(livro.preco_venda),
      pesoKg: Number(livro.peso_kg ?? 0.45),
      quantidade,
      disponivel
    };
    if (livro.status !== 'ATIVO' || disponivel <= 0) {
      return { ...base, ok: false, mensagem: 'Livro indisponível em estoque (RN0031).' };
    }
    if (quantidade > disponivel) {
      return {
        ...base,
        ok: false,
        mensagem: 'Quantidade solicitada (' + quantidade + ') superior ao estoque disponível (' + disponivel + ') (RN0031).'
      };
    }
    return { ...base, ok: true, mensagem: 'Disponível.' };
  });

  return { ok: resultado.every((i) => i.ok), itens: resultado };
}

// ---------------------------------------------------------------------------
// RF0034 — Frete
// ---------------------------------------------------------------------------
async function resolverUf({ enderecoId, uf, estado }) {
  if (enderecoId) {
    if (isSupabaseConfigured() && ehUuid(enderecoId)) {
      const { data } = await supabase
        .from('enderecos')
        .select('estado')
        .eq('id', enderecoId)
        .maybeSingle();
      if (data?.estado) return String(data.estado).trim().toUpperCase();
    }
    const clientes = await listarTodosClientes();
    for (const c of clientes) {
      const end = (c.enderecos || []).find(e => e.id === enderecoId);
      if (end?.estado) return String(end.estado).trim().toUpperCase();
    }
    return 'SP';
  }
  return (uf || estado || '').toString().trim().toUpperCase() || null;
}

export async function calcularFreteItens({ itens, enderecoId, uf, estado, cep, clienteId }) {
  const validacao = await validarItens(itens);
  const siglaUf = (await resolverUf({ enderecoId, uf, estado, clienteId })) || 'SP';
  const frete = R.calcularFrete(validacao.itens, siglaUf);
  return { ...frete, itens: validacao.itens };
}

// ---------------------------------------------------------------------------
// Cupons
// ---------------------------------------------------------------------------
async function resolverCupons(codigos, cliente, erros) {
  const unicos = [...new Set((codigos || []).map((c) => String(c).trim().toUpperCase()).filter(Boolean))];
  if (unicos.length === 0) return [];

  const hoje = hojeLocal();
  const cupons = [];

  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('cupons')
      .select('*')
      .in('codigo', unicos);

    if (error) {
      throw new Error('Erro ao consultar cupons no Supabase: ' + error.message);
    }

    const mapa = new Map((data || []).map(c => [String(c.codigo).toUpperCase(), c]));
    for (const codigo of unicos) {
      const c = mapa.get(codigo);
      if (!c) {
        erros.push('Cupom ' + codigo + ' inexistente.');
      } else if (c.utilizado) {
        erros.push('Cupom ' + codigo + ' já foi utilizado.');
      } else if (c.data_validade && String(c.data_validade) < hoje) {
        erros.push('Cupom ' + codigo + ' está vencido.');
      } else if (
        c.cliente_id &&
        cliente &&
        c.cliente_id !== cliente.uuid &&
        c.cliente_id !== cliente.id &&
        c.cliente_id !== cliente.codigo
      ) {
        erros.push('Cupom ' + codigo + ' não pertence ao cliente.');
      } else {
        cupons.push({ id: c.id, codigo: c.codigo, tipo: c.tipo, valorCentavos: R.aCentavos(c.valor) });
      }
    }
    return cupons;
  }

  const clienteId = cliente?.id || cliente?.codigo;
  for (const codigo of unicos) {
    const c = localStore.buscarCupom(codigo);
    if (!c) erros.push('Cupom ' + codigo + ' inexistente.');
    else if (c.utilizado) erros.push('Cupom ' + codigo + ' já foi utilizado.');
    else if (c.data_validade && c.data_validade < hoje) erros.push('Cupom ' + codigo + ' está vencido.');
    else if (c.cliente_id && c.cliente_id !== clienteId && c.cliente_id !== 'CLI-001' && clienteId !== 'CLI-001') {
      erros.push('Cupom ' + codigo + ' não pertence ao cliente.');
    } else {
      cupons.push({ id: c.id, codigo: c.codigo, tipo: c.tipo, valorCentavos: R.aCentavos(c.valor) });
    }
  }
  return cupons;
}

// ---------------------------------------------------------------------------
// Avaliacao consolidada da compra (previa e finalizacao)
// ---------------------------------------------------------------------------
async function avaliarCompra({ cliente, itens, uf, cuponsCodigos = [], cartoesValores = [] }) {
  const erros = [];

  const validacao = await validarItens(itens);
  validacao.itens.filter((i) => !i.ok).forEach((i) => erros.push((i.titulo || i.livroId) + ': ' + i.mensagem));

  const subtotalCentavos = validacao.itens.reduce((s, i) => s + R.aCentavos(i.precoUnitario) * i.quantidade, 0);
  const frete = uf ? R.calcularFrete(validacao.itens, uf) : null;
  const totalCentavos = subtotalCentavos + (frete ? frete.centavos : 0);

  const cupons = await resolverCupons(cuponsCodigos, cliente, erros);
  const pagamento = R.validarPagamento({
    totalCentavos,
    cupons,
    cartoes: cartoesValores.map((v) => ({ valorCentavos: R.aCentavos(R.parseValorMonetario(v)) }))
  });
  erros.push(...pagamento.erros);

  return { validacao, subtotalCentavos, frete, totalCentavos, cupons, pagamento, erros };
}

/** Previa exibida no checkout (RF0034, RF0037, RN0033-RN0036). Nao grava nada. */
export async function previaCheckout(body) {
  const cliente = body.clienteId || body.clienteCodigo ? await carregarClienteAtivo(body.clienteId ?? body.clienteCodigo) : null;
  const uf = await resolverUf({ enderecoId: body.enderecoId, uf: body.uf });
  const avaliacao = await avaliarCompra({
    cliente,
    itens: body.itens,
    uf,
    cuponsCodigos: body.cupons,
    cartoesValores: (body.cartoes || []).map((c) => c.valor)
  });
  const { pagamento } = avaliacao;
  return {
    valido: avaliacao.erros.length === 0 && Boolean(avaliacao.frete),
    erros: avaliacao.erros,
    subtotal: R.deCentavos(avaliacao.subtotalCentavos),
    frete: avaliacao.frete ? avaliacao.frete.valor : 0,
    criterioFrete: avaliacao.frete ? avaliacao.frete.criterio : null,
    total: R.deCentavos(avaliacao.totalCentavos),
    somaCupons: R.deCentavos(pagamento.somaCuponsCentavos),
    somaCartoes: R.deCentavos(pagamento.somaCartoesCentavos),
    restante: R.deCentavos(pagamento.restanteCentavos),
    troco: R.deCentavos(pagamento.trocoCentavos),
    itens: avaliacao.validacao.itens
  };
}

// ---------------------------------------------------------------------------
// Dados do cliente para o checkout
// ---------------------------------------------------------------------------
async function carregarClienteAtivo(referencia) {
  const clientes = await listarTodosClientes();
  const c = clientes.find(cl => cl.id === referencia || cl.codigo === referencia || cl.uuid === referencia);
  if (!c) throw new ErroNegocio('Cliente não encontrado.', [], 404);
  if (c.status !== 'ATIVO') throw new ErroNegocio('Cliente inativo não pode realizar compras.', []);
  return c;
}

export async function listarClientesAtivos() {
  const clientes = await listarTodosClientes();
  return clientes
    .filter(c => c.status === 'ATIVO')
    .map(c => ({ id: c.id, uuid: c.uuid, codigo: c.codigo, nome: c.nome }));
}

export async function obterDadosCheckout(referencia) {
  const c = await carregarClienteAtivo(referencia);
  let cupons = [];

  if (isSupabaseConfigured()) {
    let query = supabase.from('cupons').select('*').eq('utilizado', false);
    if (c.uuid) {
      query = query.or(`cliente_id.is.null,cliente_id.eq.${c.uuid}`);
    } else {
      query = query.is('cliente_id', null);
    }
    const { data, error } = await query.order('valor', { ascending: false });
    if (!error && Array.isArray(data)) {
      const hoje = hojeLocal();
      cupons = data.filter(cp => !cp.data_validade || String(cp.data_validade) >= hoje);
    }
  } else {
    cupons = localStore.obterCupons(c.codigo || c.id);
  }

  return {
    cliente: { id: c.id, uuid: c.uuid, codigo: c.codigo, nome: c.nome, status: c.status },
    id: c.id,
    uuid: c.uuid,
    codigo: c.codigo,
    nome: c.nome,
    status: c.status,
    enderecos: c.enderecos || [],
    cartoes: c.cartoes || [],
    cupons: cupons.map(cp => ({ id: cp.id, codigo: cp.codigo, tipo: cp.tipo, valor: Number(cp.valor) }))
  };
}

// ---------------------------------------------------------------------------
// RF0033 / RF0037 / RF0038 / RN0037 / RN0038 — Criacao e Ciclo de Vida do Pedido
// ---------------------------------------------------------------------------
async function resolverEndereco(cliente, entrada) {
  if (!entrada) {
    throw new ErroNegocio('Selecione ou cadastre um endereço de entrega.', ['RF0035: endereço de entrega obrigatório.']);
  }
  if (entrada.id) {
    const end = (cliente.enderecos || []).find(e => e.id === entrada.id);
    if (!end) throw new ErroNegocio('Endereço de entrega não pertence ao cliente.', []);
    return { registro: end, novo: false, estado: end.estado };
  }
  if (entrada.novo) {
    const erros = R.validarEndereco(entrada.novo);
    if (erros.length) throw new ErroNegocio('Endereço de entrega inválido (RN0023).', erros);

    const salvarNoPerfil = entrada.salvarNoPerfil !== false;
    let novoEnd = {
      id: 'end-' + Date.now(),
      fraseIdentificadora: String(entrada.novo.fraseIdentificadora ?? entrada.novo.frase_identificadora ?? 'Entrega Checkout').trim(),
      tipoResidencia: String(entrada.novo.tipoResidencia ?? entrada.novo.tipo_residencia ?? 'Casa').trim(),
      tipoLogradouro: String(entrada.novo.tipoLogradouro ?? entrada.novo.tipo_logradouro ?? 'Rua').trim(),
      logradouro: String(entrada.novo.logradouro ?? '').trim(),
      numero: String(entrada.novo.numero ?? '').trim(),
      bairro: String(entrada.novo.bairro ?? '').trim(),
      cep: String(entrada.novo.cep ?? '').trim(),
      cidade: String(entrada.novo.cidade ?? '').trim(),
      estado: String(entrada.novo.estado ?? '').trim().toUpperCase(),
      pais: String(entrada.novo.pais ?? 'Brasil').trim() || 'Brasil',
      observacoes: String(entrada.novo.observacoes ?? '').trim(),
      finalidade: String(entrada.novo.finalidade ?? 'ENTREGA').trim().toUpperCase(),
      no_perfil: salvarNoPerfil
    };

    if (isSupabaseConfigured() && cliente.uuid) {
      const { data: endCriado, error: errEnd } = await supabase
        .from('enderecos')
        .insert({
          cliente_id: cliente.uuid,
          frase_identificadora: novoEnd.fraseIdentificadora,
          tipo_residencia: novoEnd.tipoResidencia,
          tipo_logradouro: novoEnd.tipoLogradouro,
          logradouro: novoEnd.logradouro,
          numero: novoEnd.numero,
          bairro: novoEnd.bairro,
          cep: novoEnd.cep,
          cidade: novoEnd.cidade,
          estado: novoEnd.estado,
          pais: novoEnd.pais,
          observacoes: novoEnd.observacoes,
          finalidade: novoEnd.finalidade,
          no_perfil: salvarNoPerfil
        })
        .select('id')
        .single();
      if (errEnd) throw new Error('Falha ao salvar endereço de entrega no Supabase: ' + errEnd.message);
      novoEnd.id = endCriado.id;
    }

    if (salvarNoPerfil) {
      try {
        const clientes = listarTodosClientesLocal();
        const cli = clientes.find(c => c.id === cliente.id || c.codigo === cliente.codigo);
        if (cli) {
          cli.enderecos = cli.enderecos || [];
          cli.enderecos.push(novoEnd);
          salvarTodosClientesLocal(clientes);
        }
      } catch (_) {}
    }

    return {
      novo: true,
      registro: novoEnd,
      salvarNoPerfil,
      estado: novoEnd.estado
    };
  }
  throw new ErroNegocio('Selecione ou cadastre um endereço de entrega.', ['RF0035: endereço de entrega obrigatório.']);
}

async function resolverCartoes(cliente, lista) {
  const resolvidos = [];
  const erros = [];
  const idsUsados = new Set();

  for (const [indice, entrada] of (lista || []).entries()) {
    const rotulo = 'Cartão ' + (indice + 1);
    const valorCentavos = entrada.valorCentavos != null ? Number(entrada.valorCentavos) : R.aCentavos(R.parseValorMonetario(entrada.valor));
    const cardIdRef = entrada.cartaoId || entrada.id;
    if (cardIdRef) {
      if (idsUsados.has(cardIdRef)) {
        erros.push(rotulo + ': o mesmo cartão foi informado mais de uma vez.');
        continue;
      }
      idsUsados.add(cardIdRef);
      const card = (cliente.cartoes || []).find(c => c.id === cardIdRef);
      if (!card) erros.push(rotulo + ': cartão não pertence ao cliente.');
      else resolvidos.push({ id: card.id, novo: false, valorCentavos, dados: card });
    } else if (entrada.novo) {
      const errosCartao = R.validarCartao(entrada.novo).map((e) => rotulo + ': ' + e);
      erros.push(...errosCartao);
      if (!errosCartao.length) {
        const salvarNoPerfil = entrada.salvarNoPerfil !== false;
        const novoCard = {
          id: 'card-' + Date.now() + '-' + indice,
          numero: String(entrada.novo.numero ?? '').trim(),
          nomeImpresso: String(entrada.novo.nomeImpresso ?? entrada.novo.nome_impresso ?? '').trim(),
          bandeira: String(entrada.novo.bandeira ?? '').trim().toUpperCase(),
          cvv: String(entrada.novo.cvv ?? '').trim(),
          preferencial: Boolean(entrada.novo.preferencial),
          no_perfil: salvarNoPerfil
        };

        if (isSupabaseConfigured() && cliente.uuid) {
          const { data: cardCriado, error: errCard } = await supabase
            .from('cartoes')
            .insert({
              cliente_id: cliente.uuid,
              numero: novoCard.numero,
              nome_impresso: novoCard.nomeImpresso,
              bandeira: novoCard.bandeira,
              cvv: novoCard.cvv,
              preferencial: novoCard.preferencial,
              no_perfil: salvarNoPerfil
            })
            .select('id')
            .single();
          if (errCard) throw new Error('Falha ao salvar cartão no Supabase: ' + errCard.message);
          novoCard.id = cardCriado.id;
        }

        if (salvarNoPerfil) {
          try {
            const clientes = listarTodosClientesLocal();
            const cli = clientes.find(c => c.id === cliente.id || c.codigo === cliente.codigo);
            if (cli) {
              cli.cartoes = cli.cartoes || [];
              cli.cartoes.push(novoCard);
              salvarTodosClientesLocal(clientes);
            }
          } catch (_) {}
        }

        resolvidos.push({
          id: novoCard.id,
          novo: true,
          dados: novoCard,
          salvarNoPerfil,
          valorCentavos
        });
      }
    }
  }

  return { resolvidos, erros };
}

export async function criarPedido(body) {
  const cliente = await carregarClienteAtivo(body.clienteId || body.clienteCodigo);

  // Normalizacao do endereco: suporta body.endereco OU body.enderecoEntregaId / body.novoEndereco
  let entradaEndereco = body.endereco;
  if (!entradaEndereco) {
    if (body.enderecoEntregaId || body.enderecoId) {
      entradaEndereco = { id: body.enderecoEntregaId || body.enderecoId };
    } else if (body.novoEndereco) {
      entradaEndereco = { novo: body.novoEndereco, salvarNoPerfil: body.salvarNovoEnderecoNoPerfil !== false };
    }
  }

  // Normalizacao de cartoes e cupons
  let listaCartoes = Array.isArray(body.cartoes) ? [...body.cartoes] : [];
  let listaCupons = Array.isArray(body.cupons) ? [...body.cupons] : [];

  if (Array.isArray(body.pagamentos)) {
    body.pagamentos.forEach(p => {
      if (p.tipo === 'CUPOM' && p.cupomCodigo) {
        if (!listaCupons.includes(p.cupomCodigo)) listaCupons.push(p.cupomCodigo);
      } else if (p.tipo === 'CARTAO') {
        if (p.novoCartao) {
          listaCartoes.push({ novo: p.novoCartao, valor: p.valor, salvarNoPerfil: p.salvarNovoCartaoNoPerfil !== false });
        } else if (p.cartaoId) {
          listaCartoes.push({ id: p.cartaoId, valor: p.valor });
        }
      }
    });
  }

  // Valida endereco antes de persistir cartoes/endereco
  let ufPrevia = null;
  if (entradaEndereco?.id) {
    const eExist = (cliente.enderecos || []).find(e => e.id === entradaEndereco.id);
    if (!eExist) throw new ErroNegocio('Endereço de entrega não pertence ao cliente.', []);
    ufPrevia = eExist.estado;
  } else if (entradaEndereco?.novo) {
    const errosEnd = R.validarEndereco(entradaEndereco.novo);
    if (errosEnd.length) throw new ErroNegocio('Endereço de entrega inválido (RN0023).', errosEnd);
    ufPrevia = String(entradaEndereco.novo.estado || '').trim().toUpperCase();
  } else {
    throw new ErroNegocio('Selecione ou cadastre um endereço de entrega.', ['RF0035: endereço de entrega obrigatório.']);
  }

  // Valida cartoes e pagamento ANTES de inserir novo endereco/cartao no Supabase (evita orfaos em 422!)
  const errosPreCartao = [];
  const idsUsados = new Set();
  const valoresCartoes = [];
  for (const [indice, entrada] of listaCartoes.entries()) {
    const rotulo = 'Cartão ' + (indice + 1);
    const vCent = entrada.valorCentavos != null ? Number(entrada.valorCentavos) : R.aCentavos(R.parseValorMonetario(entrada.valor));
    valoresCartoes.push(R.deCentavos(vCent));
    const cardIdRef = entrada.cartaoId || entrada.id;
    if (cardIdRef) {
      if (idsUsados.has(cardIdRef)) {
        errosPreCartao.push(rotulo + ': o mesmo cartão foi informado mais de uma vez.');
      } else {
        idsUsados.add(cardIdRef);
        if (!(cliente.cartoes || []).some(c => c.id === cardIdRef)) {
          errosPreCartao.push(rotulo + ': cartão não pertence ao cliente.');
        }
      }
    } else if (entrada.novo) {
      errosPreCartao.push(...R.validarCartao(entrada.novo).map(e => rotulo + ': ' + e));
    }
  }
  if (errosPreCartao.length) {
    throw new ErroNegocio('Dados de cartão inválidos.', errosPreCartao);
  }

  // RN0032: Revalidacao de estoque e pagamento (RN0033-RN0036)
  const avaliacao = await avaliarCompra({
    cliente,
    itens: body.itens,
    uf: ufPrevia,
    cuponsCodigos: listaCupons,
    cartoesValores: valoresCartoes
  });

  if (avaliacao.erros.length) {
    throw new ErroNegocio('Não foi possível finalizar o pedido.', avaliacao.erros);
  }

  // Agora sim persiste novo endereco / novos cartoes se aplicavel
  const endereco = await resolverEndereco(cliente, entradaEndereco);
  const { resolvidos: cartoes, erros: errosCartao } = await resolverCartoes(cliente, listaCartoes);
  if (errosCartao.length) {
    throw new ErroNegocio('Dados de cartão inválidos.', errosCartao);
  }

  // Comportamento do Sistema (RF0037):
  // 1. Status inicial EM PROCESSAMENTO -> validacao simulada -> APROVADA ou REPROVADA (RN0038)
  const pedidoId = 'PED-' + new Date().getFullYear() + '-' + String(Date.now()).slice(-6);
  const dataHoje = hojeLocal();
  const descontoCentavos = Math.min(avaliacao.pagamento.somaCuponsCentavos, avaliacao.totalCentavos);

  let pagamentoAprovado = true;
  let motivoReprovacao = null;

  if (body.simularReprovacao) {
    pagamentoAprovado = false;
    motivoReprovacao = 'Operadora de cartão recusou a transação (simularReprovacao ativado).';
  } else {
    for (const c of cartoes) {
      const nome = String(c.dados?.nome_impresso || c.dados?.nomeImpresso || '').toUpperCase();
      const num = String(c.dados?.numero || '').replace(/\D/g, '');
      const cvv = String(c.dados?.cvv || '');
      if (nome.includes('REPROVAR') || nome.includes('REPROVADA') || nome.includes('RECUSADO') || num.startsWith('9999') || cvv === '999') {
        pagamentoAprovado = false;
        motivoReprovacao = 'Operadora de cartão recusou o cartão final ' + (num.slice(-4) || 'inválido') + '.';
        break;
      }
    }
  }

  const statusFinal = pagamentoAprovado ? 'APROVADA' : 'REPROVADA';
  const statusPagamento = pagamentoAprovado ? 'APROVADO' : 'REPROVADO';

  let itensPedido = avaliacao.validacao.itens.map((i) => ({
    id: 'item-' + pedidoId + '-' + (i.codigo || i.livroId),
    pedido_id: pedidoId,
    livro_id: i.livroId,
    titulo_livro: i.titulo,
    autor: i.autor,
    categoria: i.categoria,
    quantidade: i.quantidade,
    preco_unitario: i.precoUnitario,
    status_item: statusFinal
  }));

  let pagamentos = [
    ...avaliacao.cupons.map((c) => ({
      id: 'pag-' + pedidoId + '-' + c.codigo,
      pedido_id: pedidoId,
      forma_pagamento: c.tipo === 'TROCA' ? 'CUPOM_TROCA' : 'CUPOM_PROMOCIONAL',
      cupom_id: ehUuid(c.id) ? c.id : null,
      cupom_codigo: c.codigo,
      valor: R.deCentavos(c.valorCentavos),
      status: statusPagamento
    })),
    ...cartoes.map((c, idx) => ({
      id: 'pag-' + pedidoId + '-card-' + idx,
      pedido_id: pedidoId,
      forma_pagamento: 'CARTAO_CREDITO',
      cartao_id: ehUuid(c.dados?.id) ? c.dados.id : null,
      valor: R.deCentavos(c.valorCentavos),
      status: statusPagamento
    }))
  ];

  let cupomTroca = null;
  const valorSubtotal = R.deCentavos(avaliacao.subtotalCentavos);
  const valorFrete = R.deCentavos(avaliacao.frete.centavos);
  const valorDesconto = R.deCentavos(descontoCentavos);
  const valorTotal = R.deCentavos(avaliacao.totalCentavos);

  // Persistencia REAL no PostgreSQL (Supabase)
  if (isSupabaseConfigured() && cliente.uuid) {
    const { error: errPed } = await supabase.from('pedidos').insert({
      id: pedidoId,
      cliente_id: cliente.uuid,
      endereco_entrega_id: ehUuid(endereco.registro?.id) ? endereco.registro.id : null,
      data: dataHoje,
      valor_subtotal: valorSubtotal,
      valor_frete: valorFrete,
      valor_desconto: valorDesconto,
      valor_total: valorTotal,
      status: statusFinal
    });
    if (errPed) throw new Error('Falha ao gravar pedido no Supabase: ' + errPed.message);

    const { data: itensSalvos, error: errItens } = await supabase
      .from('itens_pedido')
      .insert(
        avaliacao.validacao.itens.map(i => ({
          pedido_id: pedidoId,
          livro_id: ehUuid(i.livroId) ? i.livroId : null,
          titulo_livro: i.titulo,
          autor: i.autor || '',
          quantidade: i.quantidade,
          preco_unitario: i.precoUnitario,
          status_item: statusFinal
        }))
      )
      .select();
    if (errItens) throw new Error('Falha ao gravar itens do pedido no Supabase: ' + errItens.message);
    if (Array.isArray(itensSalvos)) {
      itensPedido = itensSalvos.map((it, idx) => ({
        ...it,
        categoria: avaliacao.validacao.itens[idx]?.categoria || 'Literatura Brasileira'
      }));
    }

    if (pagamentos.length > 0) {
      const { data: pagsSalvos, error: errPags } = await supabase
        .from('pagamentos_pedido')
        .insert(
          pagamentos.map(p => ({
            pedido_id: pedidoId,
            forma_pagamento: p.forma_pagamento,
            cartao_id: p.cartao_id || null,
            cupom_id: p.cupom_id || null,
            valor: p.valor,
            status: statusPagamento
          }))
        )
        .select();
      if (errPags) throw new Error('Falha ao gravar pagamentos do pedido no Supabase: ' + errPags.message);
      if (Array.isArray(pagsSalvos)) pagamentos = pagsSalvos;
    }

    if (pagamentoAprovado) {
      // RF0053, RN0028: Baixa real de estoque no Supabase SOMENTE nas compras aprovadas
      for (const item of avaliacao.validacao.itens) {
        const novaQtd = Math.max(0, Number(item.estoqueAtual ?? item.disponivel) - Number(item.quantidade));
        const novoSt = calcularStatusEstoque(novaQtd, item.estoqueMinimo);
        const { error: errEst } = await supabase
          .from('estoque')
          .update({ quantidade: novaQtd, status: novoSt, updated_at: new Date().toISOString() })
          .eq('livro_id', item.livroId);
        if (errEst) console.warn('[SUPABASE] Erro ao baixar estoque de', item.codigo, errEst.message);
      }

      // Baixa real nos cupons utilizados
      if (avaliacao.cupons.length > 0) {
        const codsUsados = avaliacao.cupons.map(c => c.codigo);
        const { error: errCup } = await supabase
          .from('cupons')
          .update({ utilizado: true })
          .in('codigo', codsUsados);
        if (errCup) console.warn('[SUPABASE] Erro ao marcar cupons utilizados:', errCup.message);
      }

      // RN0036: Cupom de troca automatico para a diferenca (troco)
      if (avaliacao.pagamento.trocoCentavos > 0) {
        const codTroco = 'TR-' + new Date().getFullYear() + '-' + Date.now().toString(36).toUpperCase().slice(-6);
        const valorTroco = R.deCentavos(avaliacao.pagamento.trocoCentavos);
        const { data: cupCriado, error: errTroco } = await supabase
          .from('cupons')
          .insert({
            codigo: codTroco,
            tipo: 'TROCA',
            valor: valorTroco,
            cliente_id: cliente.uuid,
            utilizado: false,
            pedido_origem_id: pedidoId,
            data_validade: '2026-12-31'
          })
          .select()
          .single();
        if (errTroco) throw new Error('Falha ao emitir cupom de troco no Supabase: ' + errTroco.message);
        cupomTroca = cupCriado;
      }
    } else {
      console.log('[PAGAMENTO REPROVADO] Pedido #' + pedidoId + ' gravado no Supabase como REPROVADA. Estoque preservado.');
    }

    // RNF0012: Log de auditoria da transacao
    await registrarLogs([{
      usuario: cliente.codigo || 'CLIENTE',
      operacao: pagamentoAprovado ? 'CRIACAO_PEDIDO_APROVADO' : 'CRIACAO_PEDIDO_REPROVADO',
      entidade: 'pedidos',
      registro_id: pedidoId,
      detalhes: {
        status: statusFinal,
        valor_subtotal: valorSubtotal,
        valor_frete: valorFrete,
        valor_desconto: valorDesconto,
        valor_total: valorTotal,
        qtd_itens: itensPedido.reduce((s, i) => s + Number(i.quantidade || 1), 0),
        cupons: avaliacao.cupons.map(c => c.codigo),
        qtd_cartoes: cartoes.length,
        cupom_troco: cupomTroca?.codigo || null
      }
    }]);
  }

  const novoPedido = {
    id: pedidoId,
    cliente_id: cliente.codigo || cliente.id,
    cliente_uuid: cliente.uuid || null,
    clientes: {
      id: cliente.uuid || cliente.id,
      codigo: cliente.codigo,
      nome: cliente.nome,
      cpf: cliente.cpf,
      email: cliente.email
    },
    endereco_entrega_id: endereco.registro?.id,
    endereco_entrega: endereco.registro,
    data: dataHoje,
    valor_subtotal: valorSubtotal,
    valor_frete: valorFrete,
    valor_desconto: valorDesconto,
    valor_total: valorTotal,
    status: statusFinal,
    status_inicial: 'EM PROCESSAMENTO',
    itens_pedido: itensPedido,
    pagamentos_pedido: pagamentos
  };

  // Espelho resiliente no localStore (caso offline)
  if (!isSupabaseConfigured()) {
    if (pagamentoAprovado) {
      localStore.darBaixaEstoque(avaliacao.validacao.itens);
      avaliacao.cupons.forEach(c => localStore.marcarCupomUtilizado(c.codigo));
      if (avaliacao.pagamento.trocoCentavos > 0) {
        const codTroco = 'TR-' + new Date().getFullYear() + '-' + Date.now().toString(36).toUpperCase().slice(-6);
        cupomTroca = localStore.inserirCupom({
          codigo: codTroco,
          tipo: 'TROCA',
          valor: R.deCentavos(avaliacao.pagamento.trocoCentavos),
          clienteId: cliente.codigo || cliente.id,
          pedidoOrigemId: pedidoId
        });
      }
    }
    localStore.inserirPedido(novoPedido);
  }

  return {
    pedido: {
      id: novoPedido.id,
      status: novoPedido.status,
      status_inicial: 'EM PROCESSAMENTO',
      data: novoPedido.data,
      valor_subtotal: Number(novoPedido.valor_subtotal),
      valor_frete: Number(novoPedido.valor_frete),
      valor_desconto: Number(novoPedido.valor_desconto),
      valor_total: Number(novoPedido.valor_total)
    },
    itens: novoPedido.itens_pedido,
    pagamentos: novoPedido.pagamentos_pedido,
    cupomTroca,
    aprovado: pagamentoAprovado,
    motivoReprovacao,
    frete: { valor: avaliacao.frete.valor, criterio: avaliacao.frete.criterio }
  };
}

export async function cadastrarCupom({ codigo, tipo, valor, clienteId, dataValidade }) {
  const cod = String(codigo || '').trim().toUpperCase();
  if (!cod) throw new ErroNegocio('Código do cupom é obrigatório.', []);

  const valorNum = R.parseValorMonetario(valor);
  if (!Number.isFinite(valorNum) || valorNum <= 0) {
    throw new ErroNegocio('O valor do cupom deve ser maior que zero.', []);
  }
  const tipoFinal = String(tipo || 'TROCA').trim().toUpperCase();
  const validade = dataValidade || '2026-12-31';

  if (isSupabaseConfigured()) {
    let clienteUuid = null;
    if (clienteId) {
      if (ehUuid(clienteId)) {
        clienteUuid = clienteId;
      } else {
        const { data: cli } = await supabase
          .from('clientes')
          .select('id')
          .eq('codigo', String(clienteId).trim())
          .maybeSingle();
        if (!cli) {
          throw new ErroNegocio(`Cliente ${clienteId} não encontrado para vincular o cupom.`, [], 404);
        }
        clienteUuid = cli.id;
      }
    }

    const { data, error } = await supabase
      .from('cupons')
      .upsert(
        {
          codigo: cod,
          tipo: tipoFinal,
          valor: valorNum,
          cliente_id: clienteUuid,
          utilizado: false,
          data_validade: validade
        },
        { onConflict: 'codigo' }
      )
      .select()
      .single();

    if (error) {
      throw new Error('Falha ao emitir cupom no Supabase: ' + error.message);
    }

    await registrarLogs([{
      usuario: 'ADMIN',
      operacao: 'EMISSAO_CUPOM',
      entidade: 'cupons',
      registro_id: cod,
      detalhes: { tipo: tipoFinal, valor: valorNum, clienteId: clienteId || null }
    }]);

    return data;
  }

  return localStore.inserirCupom({
    codigo: cod,
    tipo: tipoFinal,
    valor: valorNum,
    clienteId,
    dataValidade: validade
  });
}
