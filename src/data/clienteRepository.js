import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import supabase, { isSupabaseConfigured } from './supabaseClient.js';
import {
  somenteDigitos,
  cpfValido,
  formatarCpf,
  emailValido,
  validarTelefone,
  formatarTelefone,
  formatarCep,
  formatarNumeroCartao,
  validarFormatoEnderecos,
  validarFormatoCartoes
} from '../services/formatoCliente.js';

// Caminho do arquivo JSON de persistência local / fallback
const DATA_FILE = path.resolve('src/data/clientes.json');

// Bandeiras de cartão homologadas no sistema (RN0025)
export const BANDEIRAS_HOMOLOGADAS = ['VISA', 'MASTERCARD', 'ELO', 'AMERICAN EXPRESS'];

const ehUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v ?? ''));

function normalizarPayloadEndereco(e, clienteUUID) {
  return {
    cliente_id: clienteUUID,
    frase_identificadora: String(e.fraseIdentificadora ?? e.frase_identificadora ?? 'Endereco Principal').trim(),
    tipo_residencia: String(e.tipoResidencia ?? e.tipo_residencia ?? 'Casa').trim(),
    tipo_logradouro: String(e.tipoLogradouro ?? e.tipo_logradouro ?? 'Rua').trim(),
    logradouro: String(e.logradouro ?? '').trim(),
    numero: String(e.numero ?? 'S/N').trim(),
    bairro: String(e.bairro ?? '').trim(),
    cep: formatarCep(e.cep),
    cidade: String(e.cidade ?? '').trim(),
    estado: String(e.estado ?? '').trim().toUpperCase(),
    pais: String(e.pais ?? 'Brasil').trim() || 'Brasil',
    observacoes: String(e.observacoes ?? '').trim(),
    finalidade: String(e.finalidade ?? 'ENTREGA').trim().toUpperCase(),
    no_perfil: e.no_perfil !== false
  };
}

function normalizarPayloadCartao(c, clienteUUID) {
  return {
    cliente_id: clienteUUID,
    numero: formatarNumeroCartao(c.numero),
    nome_impresso: String(c.nomeImpresso ?? c.nome_impresso ?? '').trim().toUpperCase(),
    bandeira: String(c.bandeira ?? 'VISA').trim().toUpperCase(),
    cvv: somenteDigitos(c.cvv) || String(c.cvv ?? '').trim(),
    preferencial: Boolean(c.preferencial),
    no_perfil: c.no_perfil !== false
  };
}

async function sincronizarEnderecosSupabase(clienteUUID, listaEnderecos) {
  if (!isSupabaseConfigured() || !clienteUUID || !Array.isArray(listaEnderecos)) return listaEnderecos;

  const { data: existentes } = await supabase
    .from('enderecos')
    .select('id, no_perfil')
    .eq('cliente_id', clienteUUID);

  const idsMantidos = new Set();
  const atualizados = [];

  for (const e of listaEnderecos) {
    const payload = normalizarPayloadEndereco(e, clienteUUID);
    if (ehUuid(e.id)) {
      const { data: upd, error: errUpd } = await supabase
        .from('enderecos')
        .update(payload)
        .eq('id', e.id)
        .eq('cliente_id', clienteUUID)
        .select('id')
        .maybeSingle();
      if (errUpd) throw errUpd;
      if (upd?.id) {
        idsMantidos.add(upd.id);
        atualizados.push({ ...e, id: upd.id });
        continue;
      }
    }
    const { data: ins, error: errIns } = await supabase
      .from('enderecos')
      .insert(payload)
      .select('id')
      .single();
    if (errIns) throw errIns;
    idsMantidos.add(ins.id);
    atualizados.push({ ...e, id: ins.id });
  }

  for (const ex of (existentes || [])) {
    if (ex.no_perfil !== false && !idsMantidos.has(ex.id)) {
      const { error: errDel } = await supabase
        .from('enderecos')
        .delete()
        .eq('id', ex.id)
        .eq('cliente_id', clienteUUID);
      if (errDel) {
        // Se referenciado por pedido (ON DELETE RESTRICT), apenas oculta do perfil
        await supabase
          .from('enderecos')
          .update({ no_perfil: false })
          .eq('id', ex.id)
          .eq('cliente_id', clienteUUID);
      }
    }
  }

  return atualizados;
}

async function sincronizarCartoesSupabase(clienteUUID, listaCartoes) {
  if (!isSupabaseConfigured() || !clienteUUID || !Array.isArray(listaCartoes)) return listaCartoes;

  const { data: existentes } = await supabase
    .from('cartoes')
    .select('id, no_perfil')
    .eq('cliente_id', clienteUUID);

  const idsMantidos = new Set();
  const atualizados = [];

  for (const c of listaCartoes) {
    const payload = normalizarPayloadCartao(c, clienteUUID);
    if (ehUuid(c.id)) {
      const { data: upd, error: errUpd } = await supabase
        .from('cartoes')
        .update(payload)
        .eq('id', c.id)
        .eq('cliente_id', clienteUUID)
        .select('id')
        .maybeSingle();
      if (errUpd) throw errUpd;
      if (upd?.id) {
        idsMantidos.add(upd.id);
        atualizados.push({ ...c, id: upd.id, nomeImpresso: payload.nome_impresso, bandeira: payload.bandeira });
        continue;
      }
    }
    const { data: ins, error: errIns } = await supabase
      .from('cartoes')
      .insert(payload)
      .select('id')
      .single();
    if (errIns) throw errIns;
    idsMantidos.add(ins.id);
    atualizados.push({ ...c, id: ins.id, nomeImpresso: payload.nome_impresso, bandeira: payload.bandeira });
  }

  for (const ex of (existentes || [])) {
    if (ex.no_perfil !== false && !idsMantidos.has(ex.id)) {
      const { error: errDel } = await supabase
        .from('cartoes')
        .delete()
        .eq('id', ex.id)
        .eq('cliente_id', clienteUUID);
      if (errDel) {
        await supabase
          .from('cartoes')
          .update({ no_perfil: false })
          .eq('id', ex.id)
          .eq('cliente_id', clienteUUID);
      }
    }
  }

  return atualizados;
}

/**
 * Utilitário para gerar hash seguro de senha (RNF0033)
 */
export function gerarHashSenha(senha) {
  return crypto.createHash('sha256').update(senha).digest('hex');
}

/**
 * Validação de Senha Forte (RNF0031)
 * Regra: Mínimo 8 caracteres, pelo menos uma letra maiúscula,
 * uma minúscula e um caractere especial.
 */
export function validarSenhaForte(senha) {
  if (!senha || typeof senha !== 'string') return false;
  const temTamanhoMinimo = senha.length >= 8;
  const temMaiuscula = /[A-Z]/.test(senha);
  const temMinuscula = /[a-z]/.test(senha);
  const temEspecial = /[^A-Za-z0-9]/.test(senha);
  return temTamanhoMinimo && temMaiuscula && temMinuscula && temEspecial;
}

/**
 * Lê todos os clientes do arquivo JSON local (fallback)
 */
export function listarTodosClientesLocal() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, '[]', 'utf8');
      return [];
    }
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error('Erro ao ler clientes.json:', err);
    return [];
  }
}

/**
 * Salva a lista de clientes no arquivo JSON local
 */
export function salvarTodosClientesLocal(clientes) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(clientes, null, 2), 'utf8');
  } catch (err) {
    console.error('Erro ao salvar clientes.json:', err);
  }
}

/**
 * Converte registro relacional do Supabase para o modelo de domínio
 */
function mapearClienteSupabase(c) {
  const tel = Array.isArray(c.telefones) && c.telefones.length > 0 ? c.telefones[0] : null;
  return {
    id: c.codigo || c.id,
    uuid: c.id,
    codigo: c.codigo,
    nome: c.nome,
    cpf: c.cpf,
    email: c.email,
    senhaHash: c.senha_hash,
    telefone: tel ? {
      tipo: tel.tipo,
      ddd: tel.ddd,
      numero: tel.numero
    } : { tipo: 'CELULAR', ddd: '11', numero: '99999-9999' },
    dataNascimento: c.data_nascimento,
    genero: c.genero,
    ranking: c.ranking,
    status: c.status,
    enderecos: (c.enderecos || []).filter(e => e.no_perfil !== false).map(e => ({
      id: e.id,
      fraseIdentificadora: e.frase_identificadora,
      tipoResidencia: e.tipo_residencia,
      tipoLogradouro: e.tipo_logradouro,
      logradouro: e.logradouro,
      numero: e.numero,
      bairro: e.bairro,
      cep: e.cep,
      cidade: e.cidade,
      estado: e.estado,
      pais: e.pais,
      observacoes: e.observacoes || '',
      finalidade: e.finalidade
    })),
    cartoes: (c.cartoes || []).filter(card => card.no_perfil !== false).map(card => ({
      id: card.id,
      numero: card.numero,
      nomeImpresso: card.nome_impresso,
      bandeira: card.bandeira,
      cvv: card.cvv,
      preferencial: Boolean(card.preferencial)
    })),
    transacoes: (c.pedidos || []).map(p => ({
      id: p.id,
      data: p.data,
      valor: Number(p.valor_total),
      status: p.status,
      itens: (p.itens_pedido || []).map(item => item.titulo_livro)
    }))
  };
}

/**
 * Consulta de todos os clientes (com suporte a Supabase e fallback local)
 */
export async function listarTodosClientes() {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('clientes')
        .select(`
          id,
          codigo,
          nome,
          cpf,
          email,
          senha_hash,
          data_nascimento,
          genero,
          ranking,
          status,
          telefones ( tipo, ddd, numero ),
          enderecos ( id, frase_identificadora, tipo_residencia, tipo_logradouro, logradouro, numero, bairro, cep, cidade, estado, pais, observacoes, finalidade, no_perfil ),
          cartoes ( id, numero, nome_impresso, bandeira, cvv, preferencial, no_perfil ),
          pedidos ( id, data, valor_total, status, itens_pedido ( titulo_livro, autor, quantidade, preco_unitario ) )
        `)
        .order('codigo', { ascending: true });

      if (error) {
        console.warn('[SUPABASE] Erro na consulta de clientes. Utilizando fallback local:', error.message);
        return listarTodosClientesLocal();
      }

      if (data && data.length > 0) {
        return data.map(mapearClienteSupabase);
      }
    } catch (err) {
      console.warn('[SUPABASE] Falha de comunicacao ao listar clientes. Utilizando fallback local:', err.message);
      return listarTodosClientesLocal();
    }
  }

  return listarTodosClientesLocal();
}

/**
 * Gera o próximo código único de cliente (RNF0035)
 * Exemplo: CLI-001, CLI-002, CLI-003...
 */
function gerarProximoCodigo(clientes) {
  let maxId = 0;
  for (const c of clientes) {
    const num = parseInt(c.codigo?.replace('CLI-', '') || c.id?.replace('CLI-', '') || '0', 10);
    if (!isNaN(num) && num > maxId) maxId = num;
  }
  const proximo = maxId + 1;
  return `CLI-${String(proximo).padStart(3, '0')}`;
}

/**
 * RF0024 - Consulta de clientes com filtros combinados ou isolados
 */
export async function filtrarClientes({ nome, cpf, email, status, ranking, genero }) {
  const clientes = await listarTodosClientes();
  return clientes.filter(c => {
    let match = true;
    if (nome && !c.nome.toLowerCase().includes(nome.toLowerCase())) match = false;
    if (cpf && !c.cpf.replace(/\D/g, '').includes(cpf.replace(/\D/g, ''))) match = false;
    if (email && !c.email.toLowerCase().includes(email.toLowerCase())) match = false;
    if (status && c.status.toUpperCase() !== status.toUpperCase()) match = false;
    if (ranking && Number(c.ranking) !== Number(ranking)) match = false;
    if (genero && c.genero.toLowerCase() !== genero.toLowerCase()) match = false;
    return match;
  });
}

/**
 * Busca um cliente por ID ou Código
 */
export async function buscarClientePorId(id) {
  const clientes = await listarTodosClientes();
  return clientes.find(c => c.id === id || c.codigo === id || c.uuid === id);
}

/**
 * RF0021 - Cadastrar cliente com todas as RNs aplicadas
 */
export async function cadastrarCliente(dados) {
  const erros = [];

  // RN0026: Dados obrigatórios do cliente
  if (!dados.nome?.trim()) erros.push('Nome é obrigatório (RN0026).');
  if (!dados.cpf?.trim()) erros.push('CPF é obrigatório (RN0026).');
  if (!dados.email?.trim()) erros.push('E-mail é obrigatório (RN0026).');
  if (!dados.dataNascimento) erros.push('Data de nascimento é obrigatória (RN0026).');
  if (!dados.genero) erros.push('Gênero é obrigatório (RN0026).');

  // RN0026: Telefone composto por tipo, DDD e número
  if (!dados.telefone || !dados.telefone.tipo || !dados.telefone.ddd || !dados.telefone.numero) {
    erros.push('Telefone deve ser composto por tipo, DDD e número (RN0026).');
  }

  // RNF0031 e RNF0032: Senha forte e confirmação de senha
  if (!dados.senha) {
    erros.push('Senha é obrigatória (RN0026).');
  } else {
    if (!validarSenhaForte(dados.senha)) {
      erros.push('A senha deve ter no mínimo 8 caracteres, contendo letras maiúsculas, minúsculas e caractere especial (RNF0031).');
    }
    if (dados.senha !== dados.confirmacaoSenha) {
      erros.push('A confirmação de senha deve ser idêntica à senha digitada (RNF0032).');
    }
  }

  // RN0021 e RN0022: Endereços de cobrança e entrega obrigatórios
  const enderecos = Array.isArray(dados.enderecos) ? dados.enderecos : [];
  if (enderecos.length === 0) {
    erros.push('É obrigatório cadastrar ao menos um endereço (RN0021 e RN0022).');
  } else {
    const temEntrega = enderecos.some(e => e.finalidade === 'ENTREGA' || e.finalidade === 'AMBOS');
    const temCobranca = enderecos.some(e => e.finalidade === 'COBRANCA' || e.finalidade === 'AMBOS');
    if (!temEntrega) erros.push('É obrigatório o registro de ao menos um endereço de entrega (RN0022).');
    if (!temCobranca) erros.push('É obrigatório o registro de ao menos um endereço de cobrança (RN0021).');

    // RN0023: Composição dos endereços
    enderecos.forEach((end, idx) => {
      if (!end.fraseIdentificadora?.trim()) erros.push(`Endereço #${idx + 1}: Frase curta/identificador é obrigatório (RF0026).`);
      if (!end.tipoResidencia?.trim()) erros.push(`Endereço #${idx + 1}: Tipo de residência é obrigatório (RN0023).`);
      if (!end.tipoLogradouro?.trim()) erros.push(`Endereço #${idx + 1}: Tipo de logradouro é obrigatório (RN0023).`);
      if (!end.logradouro?.trim()) erros.push(`Endereço #${idx + 1}: Logradouro é obrigatório (RN0023).`);
      if (!end.numero?.trim()) erros.push(`Endereço #${idx + 1}: Número é obrigatório (RN0023).`);
      if (!end.bairro?.trim()) erros.push(`Endereço #${idx + 1}: Bairro é obrigatório (RN0023).`);
      if (!end.cep?.trim()) erros.push(`Endereço #${idx + 1}: CEP é obrigatório (RN0023).`);
      if (!end.cidade?.trim()) erros.push(`Endereço #${idx + 1}: Cidade é obrigatória (RN0023).`);
      if (!end.estado?.trim()) erros.push(`Endereço #${idx + 1}: Estado é obrigatório (RN0023).`);
    });
  }

  // RN0024 e RN0025: Composição e bandeiras dos cartões de crédito
  const cartoes = Array.isArray(dados.cartoes) ? dados.cartoes : [];
  if (cartoes.length > 0) {
    cartoes.forEach((card, idx) => {
      if (!card.numero?.trim()) erros.push(`Cartão #${idx + 1}: Número do cartão é obrigatório (RN0024).`);
      if (!card.nomeImpresso?.trim()) erros.push(`Cartão #${idx + 1}: Nome impresso é obrigatório (RN0024).`);
      if (!card.bandeira || !BANDEIRAS_HOMOLOGADAS.includes(card.bandeira.toUpperCase())) {
        erros.push(`Cartão #${idx + 1}: Bandeira inválida. Permitidas: ${BANDEIRAS_HOMOLOGADAS.join(', ')} (RN0025).`);
      }
      if (!card.cvv?.trim()) erros.push(`Cartão #${idx + 1}: Código de segurança (CVV) é obrigatório (RN0024).`);
    });

    // RF0027: Cartão preferencial
    const temPreferencial = cartoes.some(c => c.preferencial === true);
    if (!temPreferencial) {
      cartoes[0].preferencial = true;
    }
  }

  // Validacao de formato (CPF, e-mail, telefone, CEP/UF e cartoes) antes de gravar no banco
  if (dados.cpf?.trim() && !cpfValido(dados.cpf)) {
    erros.push('CPF inválido: informe 11 dígitos com dígitos verificadores válidos (000.000.000-00) (RN0026).');
  }
  if (dados.email?.trim() && !emailValido(dados.email)) {
    erros.push('E-mail inválido: informe no formato nome@dominio.com (RN0026).');
  }
  if (dados.telefone && dados.telefone.ddd && dados.telefone.numero) {
    erros.push(...validarTelefone(dados.telefone));
  }
  erros.push(...validarFormatoEnderecos(enderecos));
  erros.push(...validarFormatoCartoes(cartoes));

  // Validação de CPF e e-mail duplicados
  const clientesExistentes = await listarTodosClientes();
  const cpfLimpo = somenteDigitos(dados.cpf);
  const jaExisteCpf = clientesExistentes.some(c => somenteDigitos(c.cpf) === cpfLimpo);
  if (jaExisteCpf) erros.push('Já existe um cliente cadastrado com este CPF.');
  const emailLimpo = String(dados.email ?? '').trim().toLowerCase();
  if (emailLimpo && clientesExistentes.some(c => String(c.email ?? '').toLowerCase() === emailLimpo)) {
    erros.push('Já existe um cliente cadastrado com este e-mail.');
  }

  if (erros.length > 0) {
    const error = new Error('Falha de validação nas regras de negócio de cliente');
    error.detalhes = erros;
    error.statusCode = 400;
    throw error;
  }

  // RNF0035: Atribuição de código único de cliente
  const novoCodigo = gerarProximoCodigo(clientesExistentes);

  const novoCliente = {
    id: novoCodigo,
    codigo: novoCodigo,
    nome: dados.nome.trim(),
    cpf: formatarCpf(dados.cpf),
    email: dados.email.trim().toLowerCase(),
    senhaHash: gerarHashSenha(dados.senha),
    telefone: formatarTelefone(dados.telefone),
    dataNascimento: dados.dataNascimento,
    genero: dados.genero,
    ranking: Number(dados.ranking) || 1, // RN0027: Ranking inicial
    status: 'ATIVO',
    enderecos: enderecos.map((end, i) => ({
      id: end.id || `end-${Date.now()}-${i}`,
      fraseIdentificadora: end.fraseIdentificadora.trim(),
      tipoResidencia: end.tipoResidencia.trim(),
      tipoLogradouro: end.tipoLogradouro.trim(),
      logradouro: end.logradouro.trim(),
      numero: end.numero.trim(),
      bairro: end.bairro.trim(),
      cep: formatarCep(end.cep),
      cidade: end.cidade.trim(),
      estado: end.estado.trim().toUpperCase(),
      pais: end.pais ? end.pais.trim() : 'Brasil',
      observacoes: end.observacoes ? end.observacoes.trim() : '',
      finalidade: end.finalidade || 'ENTREGA'
    })),
    cartoes: cartoes.map((card, i) => ({
      id: card.id || `card-${Date.now()}-${i}`,
      numero: formatarNumeroCartao(card.numero),
      nomeImpresso: card.nomeImpresso.trim().toUpperCase(),
      bandeira: card.bandeira.toUpperCase(),
      cvv: somenteDigitos(card.cvv),
      preferencial: Boolean(card.preferencial)
    })),
    transacoes: []
  };

  // Se Supabase estiver conectado, persiste nas tabelas relacionais
  if (isSupabaseConfigured()) {
    let clienteUUIDCriado = null;
    try {
      const { data: clienteCriado, error: errCli } = await supabase
        .from('clientes')
        .insert({
          codigo: novoCliente.codigo,
          nome: novoCliente.nome,
          cpf: novoCliente.cpf,
          email: novoCliente.email,
          senha_hash: novoCliente.senhaHash,
          data_nascimento: novoCliente.dataNascimento,
          genero: novoCliente.genero,
          ranking: novoCliente.ranking,
          status: novoCliente.status
        })
        .select()
        .single();

      if (errCli) throw errCli;

      const clienteUUID = clienteCriado.id;
      clienteUUIDCriado = clienteUUID;
      novoCliente.uuid = clienteUUID;

      // Inserir telefone
      const { error: errTel } = await supabase.from('telefones').insert({
        cliente_id: clienteUUID,
        tipo: novoCliente.telefone.tipo,
        ddd: novoCliente.telefone.ddd,
        numero: novoCliente.telefone.numero
      });
      if (errTel) throw errTel;

      // Inserir enderecos e capturar UUIDs reais do PostgreSQL
      if (novoCliente.enderecos.length > 0) {
        const { data: endsCriados, error: errEnds } = await supabase
          .from('enderecos')
          .insert(novoCliente.enderecos.map(e => normalizarPayloadEndereco(e, clienteUUID)))
          .select('id');
        if (errEnds) throw errEnds;
        if (Array.isArray(endsCriados)) {
          novoCliente.enderecos = novoCliente.enderecos.map((e, i) => ({
            ...e,
            id: endsCriados[i]?.id || e.id
          }));
        }
      }

      // Inserir cartoes e capturar UUIDs reais do PostgreSQL
      if (novoCliente.cartoes.length > 0) {
        const { data: cardsCriados, error: errCards } = await supabase
          .from('cartoes')
          .insert(novoCliente.cartoes.map(c => normalizarPayloadCartao(c, clienteUUID)))
          .select('id');
        if (errCards) throw errCards;
        if (Array.isArray(cardsCriados)) {
          novoCliente.cartoes = novoCliente.cartoes.map((c, i) => ({
            ...c,
            id: cardsCriados[i]?.id || c.id
          }));
        }
      }
    } catch (errSupabase) {
      console.warn('[SUPABASE] Erro ao persistir cliente no Supabase:', errSupabase.message);
      // Desfaz a gravacao parcial para nao deixar cliente sem telefone/endereco no banco
      if (clienteUUIDCriado) {
        await supabase.from('cartoes').delete().eq('cliente_id', clienteUUIDCriado);
        await supabase.from('enderecos').delete().eq('cliente_id', clienteUUIDCriado);
        await supabase.from('telefones').delete().eq('cliente_id', clienteUUIDCriado);
        await supabase.from('clientes').delete().eq('id', clienteUUIDCriado);
      }
      const err = new Error('Falha ao persistir cliente no banco de dados Supabase: ' + errSupabase.message);
      err.statusCode = 500;
      throw err;
    }
  }

  // Atualiza arquivo local
  const baseLocal = listarTodosClientesLocal();
  baseLocal.push(novoCliente);
  salvarTodosClientesLocal(baseLocal);

  return novoCliente;
}

/**
 * RF0022 - Alterar dados cadastrais de cliente
 */
export async function alterarCliente(id, dados) {
  const clientes = await listarTodosClientes();
  const index = clientes.findIndex(c => c.id === id || c.codigo === id || c.uuid === id);
  if (index === -1) {
    const error = new Error(`Cliente com ID ${id} não foi encontrado.`);
    error.statusCode = 404;
    throw error;
  }

  const erros = [];
  if (!dados.nome?.trim()) erros.push('Nome é obrigatório (RN0026).');
  if (!dados.email?.trim()) erros.push('E-mail é obrigatório (RN0026).');
  if (!dados.telefone || !dados.telefone.tipo || !dados.telefone.ddd || !dados.telefone.numero) {
    erros.push('Telefone deve ser composto por tipo, DDD e número (RN0026).');
  } else {
    erros.push(...validarTelefone(dados.telefone));
  }
  if (dados.email?.trim() && !emailValido(dados.email)) {
    erros.push('E-mail inválido: informe no formato nome@dominio.com (RN0026).');
  }
  if (Array.isArray(dados.enderecos)) erros.push(...validarFormatoEnderecos(dados.enderecos));
  if (Array.isArray(dados.cartoes)) erros.push(...validarFormatoCartoes(dados.cartoes));

  if (erros.length > 0) {
    const error = new Error('Falha na validação de alteração cadastral');
    error.detalhes = erros;
    error.statusCode = 400;
    throw error;
  }

  const clienteAtual = clientes[index];
  const clienteAtualizado = {
    ...clienteAtual,
    nome: dados.nome.trim(),
    email: dados.email.trim().toLowerCase(),
    telefone: formatarTelefone(dados.telefone),
    dataNascimento: dados.dataNascimento || clienteAtual.dataNascimento,
    genero: dados.genero || clienteAtual.genero,
    ranking: dados.ranking !== undefined ? Number(dados.ranking) : clienteAtual.ranking,
    status: dados.status ? dados.status.toUpperCase() : clienteAtual.status
  };

  if (Array.isArray(dados.enderecos)) {
    clienteAtualizado.enderecos = dados.enderecos;
  }

  if (Array.isArray(dados.cartoes)) {
    clienteAtualizado.cartoes = dados.cartoes;
  }

  // Persistência no Supabase (dados cadastrais, telefone, enderecos e cartoes)
  if (isSupabaseConfigured() && clienteAtual.uuid) {
    try {
      const { error: errUpdCli } = await supabase.from('clientes').update({
        nome: clienteAtualizado.nome,
        email: clienteAtualizado.email,
        data_nascimento: clienteAtualizado.dataNascimento,
        genero: clienteAtualizado.genero,
        ranking: clienteAtualizado.ranking,
        status: clienteAtualizado.status,
        updated_at: new Date().toISOString()
      }).eq('id', clienteAtual.uuid);
      if (errUpdCli) throw errUpdCli;

      // Atualizar ou inserir telefone
      const { data: telExistente } = await supabase
        .from('telefones')
        .select('id')
        .eq('cliente_id', clienteAtual.uuid)
        .limit(1);

      if (telExistente && telExistente.length > 0) {
        const { error: errTel } = await supabase.from('telefones').update({
          tipo: clienteAtualizado.telefone.tipo,
          ddd: clienteAtualizado.telefone.ddd,
          numero: clienteAtualizado.telefone.numero
        }).eq('id', telExistente[0].id);
        if (errTel) throw errTel;
      } else {
        const { error: errTelIns } = await supabase.from('telefones').insert({
          cliente_id: clienteAtual.uuid,
          tipo: clienteAtualizado.telefone.tipo,
          ddd: clienteAtualizado.telefone.ddd,
          numero: clienteAtualizado.telefone.numero
        });
        if (errTelIns) throw errTelIns;
      }

      if (Array.isArray(dados.enderecos)) {
        clienteAtualizado.enderecos = await sincronizarEnderecosSupabase(clienteAtual.uuid, dados.enderecos);
      }

      if (Array.isArray(dados.cartoes)) {
        clienteAtualizado.cartoes = await sincronizarCartoesSupabase(clienteAtual.uuid, dados.cartoes);
      }
    } catch (errSupabase) {
      console.warn('[SUPABASE] Erro ao atualizar cliente no Supabase:', errSupabase.message);
      const err = new Error('Falha ao atualizar cliente no banco de dados Supabase: ' + errSupabase.message);
      err.statusCode = 500;
      throw err;
    }
  }

  // Atualiza arquivo local
  const baseLocal = listarTodosClientesLocal();
  const idxLocal = baseLocal.findIndex(c => c.id === id || c.codigo === id);
  if (idxLocal !== -1) {
    baseLocal[idxLocal] = clienteAtualizado;
    salvarTodosClientesLocal(baseLocal);
  }

  return clienteAtualizado;
}

/**
 * RF0023 - Inativar / Reativar cadastro de cliente
 */
export async function alternarStatusCliente(id, novoStatus) {
  const clientes = await listarTodosClientes();
  const index = clientes.findIndex(c => c.id === id || c.codigo === id || c.uuid === id);
  if (index === -1) {
    const error = new Error(`Cliente com ID ${id} não foi encontrado.`);
    error.statusCode = 404;
    throw error;
  }

  const cliente = clientes[index];
  const statusFinal = novoStatus ? novoStatus.toUpperCase() : (cliente.status === 'ATIVO' ? 'INATIVO' : 'ATIVO');
  cliente.status = statusFinal;

  if (isSupabaseConfigured() && cliente.uuid) {
    try {
      await supabase.from('clientes').update({
        status: statusFinal,
        updated_at: new Date().toISOString()
      }).eq('id', cliente.uuid);
    } catch (errSupabase) {
      console.warn('[SUPABASE] Erro ao alterar status no Supabase:', errSupabase.message);
    }
  }

  const baseLocal = listarTodosClientesLocal();
  const idxLocal = baseLocal.findIndex(c => c.id === id || c.codigo === id);
  if (idxLocal !== -1) {
    baseLocal[idxLocal].status = statusFinal;
    salvarTodosClientesLocal(baseLocal);
  }

  return cliente;
}

/**
 * RF0028 - Alteração apenas de senha
 */
export async function alterarApenasSenha(id, { senhaNova, confirmacaoSenhaNova }) {
  const clientes = await listarTodosClientes();
  const index = clientes.findIndex(c => c.id === id || c.codigo === id || c.uuid === id);
  if (index === -1) {
    const error = new Error(`Cliente com ID ${id} não foi encontrado.`);
    error.statusCode = 404;
    throw error;
  }

  const erros = [];
  if (!senhaNova) erros.push('A nova senha é obrigatória.');
  if (!validarSenhaForte(senhaNova)) {
    erros.push('A senha deve ter no mínimo 8 caracteres, contendo letras maiúsculas, minúsculas e caractere especial (RNF0031).');
  }
  if (senhaNova !== confirmacaoSenhaNova) {
    erros.push('A confirmação de senha deve ser idêntica à nova senha (RNF0032).');
  }

  if (erros.length > 0) {
    const error = new Error('Falha na alteração exclusiva de senha');
    error.detalhes = erros;
    error.statusCode = 400;
    throw error;
  }

  const novoHash = gerarHashSenha(senhaNova);
  const cliente = clientes[index];

  if (isSupabaseConfigured() && cliente.uuid) {
    try {
      await supabase.from('clientes').update({
        senha_hash: novoHash,
        updated_at: new Date().toISOString()
      }).eq('id', cliente.uuid);
    } catch (errSupabase) {
      console.warn('[SUPABASE] Erro ao atualizar senha no Supabase:', errSupabase.message);
    }
  }

  const baseLocal = listarTodosClientesLocal();
  const idxLocal = baseLocal.findIndex(c => c.id === id || c.codigo === id);
  if (idxLocal !== -1) {
    baseLocal[idxLocal].senhaHash = novoHash;
    salvarTodosClientesLocal(baseLocal);
  }

  return { mensagem: 'Senha alterada com sucesso exclusivamente (RF0028).' };
}

/**
 * RNF0034 - Alteração isolada de endereços
 */
export async function alterarEnderecosIsolados(id, listaEnderecos) {
  const clientes = await listarTodosClientes();
  const index = clientes.findIndex(c => c.id === id || c.codigo === id || c.uuid === id);
  if (index === -1) {
    const error = new Error(`Cliente com ID ${id} não foi encontrado.`);
    error.statusCode = 404;
    throw error;
  }

  const temEntrega = listaEnderecos.some(e => e.finalidade === 'ENTREGA' || e.finalidade === 'AMBOS');
  const temCobranca = listaEnderecos.some(e => e.finalidade === 'COBRANCA' || e.finalidade === 'AMBOS');
  if (!temEntrega || !temCobranca) {
    const error = new Error('É obrigatório manter ao menos um endereço de entrega e um de cobrança (RN0021 e RN0022).');
    error.statusCode = 400;
    throw error;
  }

  if (isSupabaseConfigured() && clientes[index].uuid) {
    try {
      listaEnderecos = await sincronizarEnderecosSupabase(clientes[index].uuid, listaEnderecos);
    } catch (errSupabase) {
      console.warn('[SUPABASE] Erro ao atualizar enderecos isolados:', errSupabase.message);
      const err = new Error('Falha ao atualizar enderecos no Supabase: ' + errSupabase.message);
      err.statusCode = 500;
      throw err;
    }
  }

  clientes[index].enderecos = listaEnderecos;

  const baseLocal = listarTodosClientesLocal();
  const idxLocal = baseLocal.findIndex(c => c.id === id || c.codigo === id);
  if (idxLocal !== -1) {
    baseLocal[idxLocal].enderecos = listaEnderecos;
    salvarTodosClientesLocal(baseLocal);
  }

  return clientes[index].enderecos;
}

/**
 * REGRA CRUCIAL DE AVALIAÇÃO: Distinção entre Inativação e Exclusão!
 * - Exclusão Física: PERMITIDA APENAS se o cliente NÃO possuir transações/pedidos vinculados.
 * - Se o cliente possuir pedidos: a exclusão física é BLOQUEADA e o sistema instrui a usar a INATIVAÇÃO.
 */
export async function excluirCliente(id) {
  const clientes = await listarTodosClientes();
  const index = clientes.findIndex(c => c.id === id || c.codigo === id || c.uuid === id);
  if (index === -1) {
    const error = new Error(`Cliente com ID ${id} não foi encontrado.`);
    error.statusCode = 404;
    throw error;
  }

  const cliente = clientes[index];
  const totalTransacoes = cliente.transacoes ? cliente.transacoes.length : 0;

  if (totalTransacoes > 0) {
    const error = new Error(
      `Operação Bloqueada: O cliente "${cliente.nome}" possui ${totalTransacoes} transação(ões)/pedido(s) registrado(s). ` +
      `Para preservar a integridade fiscal, contábil e o histórico de compras, clientes com histórico NÃO podem ser excluídos fisicamente. ` +
      `Utilize a operação de INATIVAÇÃO (RF0023).`
    );
    error.statusCode = 400;
    error.tipo = 'BLOQUEIO_EXCLUSAO_HISTORICO';
    throw error;
  }

  // Se não tem pedidos, permite a exclusão física
  if (isSupabaseConfigured() && cliente.uuid) {
    try {
      const { error: errDel } = await supabase.from('clientes').delete().eq('id', cliente.uuid);
      if (errDel) throw errDel;
    } catch (errSupabase) {
      console.warn('[SUPABASE] Erro ao excluir no Supabase:', errSupabase.message);
    }
  }

  const baseLocal = listarTodosClientesLocal();
  const idxLocal = baseLocal.findIndex(c => c.id === id || c.codigo === id);
  if (idxLocal !== -1) {
    baseLocal.splice(idxLocal, 1);
    salvarTodosClientesLocal(baseLocal);
  }

  return { mensagem: `Cliente "${cliente.nome}" excluído fisicamente com sucesso.` };
}

/**
 * RF0025 - Consulta de transações do cliente
 */
export async function consultarTransacoesCliente(id) {
  const cliente = await buscarClientePorId(id);
  if (!cliente) {
    const error = new Error(`Cliente com ID ${id} não foi encontrado.`);
    error.statusCode = 404;
    throw error;
  }
  return cliente.transacoes || [];
}
