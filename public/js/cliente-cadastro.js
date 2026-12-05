/**
 * Livraria Alexandria - Portal do Cliente (Novo Cadastro RF0021 e Edicao RF0022)
 * Abre em branco por padrao para cadastro de novo cliente.
 * Permite selecionar um cliente existente (?cliente=CLI-XXX ou dropdown) para editar e persistir no Supabase.
 */

let clienteEditandoCodigo = null;
let enderecosTemporarios = [];
let cartoesTemporarios = [];

function criarEnderecoVazio() {
  return {
    fraseIdentificadora: '',
    finalidade: 'AMBOS',
    tipoResidencia: 'Casa',
    tipoLogradouro: 'Rua',
    logradouro: '',
    numero: '',
    bairro: '',
    cep: '',
    cidade: '',
    estado: 'SP',
    pais: 'Brasil',
    observacoes: ''
  };
}

function criarCartaoVazio(preferencial = false) {
  return {
    numero: '',
    nomeImpresso: '',
    bandeira: 'VISA',
    cvv: '',
    preferencial
  };
}

function escaparAttr(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Mascaras de entrada (o backend tambem valida e padroniza antes de gravar)
const apenasDigitos = (v) => String(v ?? '').replace(/\D/g, '');

function mascaraCpf(v) {
  const d = apenasDigitos(v).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

function mascaraTelefone(v) {
  const d = apenasDigitos(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  const ddd = d.slice(0, 2);
  const num = d.slice(2);
  if (num.length <= 4) return `(${ddd}) ${num}`;
  if (num.length <= 8) return `(${ddd}) ${num.slice(0, 4)}-${num.slice(4)}`;
  return `(${ddd}) ${num.slice(0, 5)}-${num.slice(5)}`;
}

function mascaraCep(v) {
  const d = apenasDigitos(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function mascaraCartao(v) {
  return apenasDigitos(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
}

function mascaraCvv(v) {
  return apenasDigitos(v).slice(0, 4);
}

function cpfValidoFront(cpf) {
  const d = apenasDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(d[t])) return false;
  }
  return true;
}

function validarFormatoFront() {
  const erros = [];
  const cpfEl = document.getElementById('cli-cpf');
  if (!clienteEditandoCodigo && !cpfValidoFront(cpfEl.value)) {
    erros.push('CPF inválido: confira os 11 dígitos (000.000.000-00).');
  }
  const email = document.getElementById('cli-email').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    erros.push('E-mail inválido: use o formato nome@dominio.com.');
  }
  const tel = apenasDigitos(document.getElementById('cli-telefone').value);
  const tipoTel = document.getElementById('cli-tel-tipo').value;
  if (tipoTel === 'CELULAR' ? !/^[1-9]\d9\d{8}$/.test(tel) : !/^[1-9]\d\d{8,9}$/.test(tel)) {
    erros.push(tipoTel === 'CELULAR'
      ? 'Celular inválido: informe DDD + 9 dígitos iniciando com 9, ex: (11) 99999-0000.'
      : 'Telefone inválido: informe DDD + 8 ou 9 dígitos, ex: (11) 3333-0000.');
  }
  enderecosTemporarios.forEach((end, i) => {
    const cep = apenasDigitos(end.cep);
    if (cep.length !== 8 || cep === '00000000') erros.push(`Endereço #${i + 1}: CEP inválido (00000-000).`);
  });
  cartoesTemporarios.forEach((card, i) => {
    const preenchido = (card.numero || '').trim() || (card.nomeImpresso || '').trim() || (card.cvv || '').trim();
    if (!preenchido) return;
    if (!/^\d{13,19}$/.test(apenasDigitos(card.numero))) erros.push(`Cartão #${i + 1}: número inválido (13 a 19 dígitos).`);
    if (!/^\d{3,4}$/.test(apenasDigitos(card.cvv))) erros.push(`Cartão #${i + 1}: CVV inválido (3 ou 4 dígitos).`);
  });
  return erros;
}

function aplicarMascarasCamposFixos() {
  const pares = [['cli-cpf', mascaraCpf], ['cli-telefone', mascaraTelefone]];
  pares.forEach(([id, fn]) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { el.value = fn(el.value); });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  atualizarBadgeCarrinho();
  aplicarMascarasCamposFixos();
  await carregarSeletorClientes();

  const sel = document.getElementById('select-cliente-conta');
  if (sel) {
    sel.addEventListener('change', () => {
      const cod = sel.value;
      if (!cod) {
        iniciarNovoCadastro();
      } else {
        atualizarParametroUrl(cod);
        carregarPerfilCliente(cod);
      }
    });
  }

  const form = document.getElementById('form-cliente-publico');
  if (form) {
    form.addEventListener('submit', salvarFormularioCliente);
  }

  // Por padrao abre LIMPO (novo cadastro). So carrega cliente se informado em ?cliente=CLI-XXX
  const params = new URLSearchParams(window.location.search);
  const clienteUrl = params.get('cliente');
  if (clienteUrl) {
    if (sel && sel.querySelector(`option[value="${clienteUrl}"]`)) {
      sel.value = clienteUrl;
    }
    await carregarPerfilCliente(clienteUrl);
  } else {
    iniciarNovoCadastro(false);
  }
});

function atualizarBadgeCarrinho() {
  const link = document.getElementById('nav-carrinho-link');
  if (!link) return;
  try {
    const raw = localStorage.getItem('alexandria:carrinho') || localStorage.getItem('@alexandria:carrinho') || '[]';
    const arr = JSON.parse(raw);
    const total = Array.isArray(arr) ? arr.reduce((s, i) => s + Number(i.quantidade || 1), 0) : 0;
    link.textContent = `Carrinho (${total})`;
  } catch {
    link.textContent = 'Carrinho (0)';
  }
}

function atualizarParametroUrl(codigo) {
  const url = new URL(window.location.href);
  if (codigo) url.searchParams.set('cliente', codigo);
  else url.searchParams.delete('cliente');
  window.history.replaceState({}, '', url.toString());
}

function limparMensagens() {
  const elErr = document.getElementById('erro-cadastro-publico');
  const elOk = document.getElementById('sucesso-cadastro-publico');
  if (elErr) { elErr.style.display = 'none'; elErr.innerHTML = ''; }
  if (elOk) { elOk.style.display = 'none'; elOk.innerHTML = ''; }
}

function mostrarErro(titulo, detalhes = []) {
  const elErr = document.getElementById('erro-cadastro-publico');
  const elOk = document.getElementById('sucesso-cadastro-publico');
  if (elOk) elOk.style.display = 'none';
  if (!elErr) return;
  const lista = Array.isArray(detalhes) && detalhes.length > 0
    ? `<ul style="margin: 6px 0 0 18px; padding: 0;">${detalhes.map(d => `<li>${escaparAttr(d)}</li>`).join('')}</ul>`
    : '';
  elErr.innerHTML = `<strong>${escaparAttr(titulo)}</strong>${lista}`;
  elErr.style.display = 'block';
  elErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function mostrarSucesso(mensagem) {
  const elErr = document.getElementById('erro-cadastro-publico');
  const elOk = document.getElementById('sucesso-cadastro-publico');
  if (elErr) elErr.style.display = 'none';
  if (!elOk) return;
  elOk.innerHTML = `<strong>${escaparAttr(mensagem)}</strong>`;
  elOk.style.display = 'block';
  elOk.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function carregarSeletorClientes() {
  const sel = document.getElementById('select-cliente-conta');
  if (!sel) return;
  const selecionadoAntes = sel.value;

  try {
    const res = await fetch('/api/clientes');
    if (!res.ok) return;
    const lista = await res.json();
    sel.innerHTML = '<option value="">-- Novo cadastro de cliente --</option>';
    (lista || []).forEach(c => {
      const cod = c.codigo || c.id;
      const opt = document.createElement('option');
      opt.value = cod;
      opt.textContent = `${cod} — ${c.nome} (${c.status})`;
      sel.appendChild(opt);
    });
    if (selecionadoAntes && sel.querySelector(`option[value="${selecionadoAntes}"]`)) {
      sel.value = selecionadoAntes;
    }
  } catch (err) {
    console.warn('Erro ao carregar lista de clientes:', err);
  }
}

function iniciarNovoCadastro(atualizarUrl = true) {
  clienteEditandoCodigo = null;
  limparMensagens();
  if (atualizarUrl) atualizarParametroUrl(null);

  const sel = document.getElementById('select-cliente-conta');
  if (sel) sel.value = '';

  const titulo = document.getElementById('titulo-form-conta');
  if (titulo) titulo.textContent = 'Novo Cadastro de Cliente (RF0021)';

  const badge = document.getElementById('badge-codigo-cliente');
  if (badge) { badge.style.display = 'none'; badge.textContent = ''; }

  const btn = document.getElementById('btn-submit-conta');
  if (btn) btn.textContent = 'Salvar Cadastro';

  document.getElementById('cli-nome').value = '';
  const cpfEl = document.getElementById('cli-cpf');
  cpfEl.value = '';
  cpfEl.removeAttribute('readonly');
  cpfEl.style.background = 'white';

  document.getElementById('cli-email').value = '';
  document.getElementById('cli-nascimento').value = '';
  document.getElementById('cli-genero').value = '';
  document.getElementById('cli-tel-tipo').value = 'CELULAR';
  document.getElementById('cli-telefone').value = '';

  const senhaEl = document.getElementById('cli-senha');
  const confEl = document.getElementById('cli-senha-confirma');
  senhaEl.value = '';
  confEl.value = '';
  senhaEl.setAttribute('required', 'true');
  confEl.setAttribute('required', 'true');
  document.getElementById('grupo-senha-cadastro').style.display = 'block';
  document.getElementById('grupo-senha-confirma').style.display = 'block';

  enderecosTemporarios = [criarEnderecoVazio()];
  cartoesTemporarios = [criarCartaoVazio(true)];

  renderizarEnderecosPublicos();
  renderizarCartoesPublicos();
}

async function carregarPerfilCliente(codigo) {
  limparMensagens();
  try {
    const res = await fetch(`/api/clientes/${encodeURIComponent(codigo)}`);
    if (!res.ok) {
      iniciarNovoCadastro();
      return;
    }
    const cliente = await res.json();
    clienteEditandoCodigo = cliente.codigo || cliente.id;
    localStorage.setItem('alexandria:cliente_codigo', clienteEditandoCodigo);

    const sel = document.getElementById('select-cliente-conta');
    if (sel && sel.querySelector(`option[value="${clienteEditandoCodigo}"]`)) {
      sel.value = clienteEditandoCodigo;
    }

    const titulo = document.getElementById('titulo-form-conta');
    if (titulo) titulo.textContent = `Dados Cadastrais — ${cliente.nome} (RF0022)`;

    const badge = document.getElementById('badge-codigo-cliente');
    if (badge) {
      badge.textContent = clienteEditandoCodigo;
      badge.style.display = 'inline-block';
    }

    const btn = document.getElementById('btn-submit-conta');
    if (btn) btn.textContent = 'Salvar Alterações';

    document.getElementById('cli-nome').value = cliente.nome || '';
    const cpfEl = document.getElementById('cli-cpf');
    cpfEl.value = cliente.cpf || '';
    cpfEl.setAttribute('readonly', 'true');
    cpfEl.style.background = '#f1f5f9';

    document.getElementById('cli-email').value = cliente.email || '';
    document.getElementById('cli-nascimento').value = cliente.dataNascimento || '';
    document.getElementById('cli-genero').value = cliente.genero || 'Masculino';

    if (cliente.telefone && typeof cliente.telefone === 'object') {
      document.getElementById('cli-tel-tipo').value = cliente.telefone.tipo || 'CELULAR';
      document.getElementById('cli-telefone').value = mascaraTelefone(`${cliente.telefone.ddd || ''}${cliente.telefone.numero || ''}`);
    } else {
      document.getElementById('cli-tel-tipo').value = 'CELULAR';
      document.getElementById('cli-telefone').value = cliente.telefone || '';
    }

    // Na edicao (RF0022), senha e opcional (alteracao exclusiva via RF0028)
    const senhaEl = document.getElementById('cli-senha');
    const confEl = document.getElementById('cli-senha-confirma');
    senhaEl.value = '';
    confEl.value = '';
    senhaEl.removeAttribute('required');
    confEl.removeAttribute('required');
    document.getElementById('grupo-senha-cadastro').style.display = 'none';
    document.getElementById('grupo-senha-confirma').style.display = 'none';

    enderecosTemporarios = Array.isArray(cliente.enderecos) && cliente.enderecos.length > 0
      ? JSON.parse(JSON.stringify(cliente.enderecos))
      : [criarEnderecoVazio()];

    cartoesTemporarios = Array.isArray(cliente.cartoes)
      ? JSON.parse(JSON.stringify(cliente.cartoes))
      : [];

    renderizarEnderecosPublicos();
    renderizarCartoesPublicos();
  } catch (err) {
    mostrarErro('Erro ao carregar dados do cliente.', [err.message]);
  }
}

function adicionarEnderecoPublico() {
  enderecosTemporarios.push({
    ...criarEnderecoVazio(),
    finalidade: 'ENTREGA'
  });
  renderizarEnderecosPublicos();
}

function removerEnderecoPublico(index) {
  if (enderecosTemporarios.length <= 1) {
    alert('É obrigatório manter ao menos um endereço cadastrado (RN0021 e RN0022).');
    return;
  }
  enderecosTemporarios.splice(index, 1);
  renderizarEnderecosPublicos();
}

function renderizarEnderecosPublicos() {
  const container = document.getElementById('container-enderecos-cliente');
  if (!container) return;
  container.innerHTML = '';

  const ufs = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

  enderecosTemporarios.forEach((end, idx) => {
    const div = document.createElement('div');
    div.style.cssText = 'background: #f8fafc; border: 1px solid #cbd5e1; padding: 14px; border-radius: 6px;';
    const ufAtual = String(end.estado || 'SP').toUpperCase();
    const optsUf = ufs.map(u => `<option value="${u}" ${ufAtual === u ? 'selected' : ''}>${u}</option>`).join('');

    div.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <strong style="color: var(--palette-navy-dark);">Endereço #${idx + 1} ${end.fraseIdentificadora ? '— ' + escaparAttr(end.fraseIdentificadora) : ''}</strong>
        <button type="button" onclick="removerEnderecoPublico(${idx})" style="color: #b91c1c; border: none; background: none; cursor: pointer; font-weight: bold; font-size: 0.8rem;">Remover</button>
      </div>
      <div style="display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 8px; margin-bottom: 8px;">
        <input type="text" placeholder="Frase identificadora (ex: Casa) *" value="${escaparAttr(end.fraseIdentificadora)}" oninput="enderecosTemporarios[${idx}].fraseIdentificadora = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <select onchange="enderecosTemporarios[${idx}].finalidade = this.value" style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
          <option value="AMBOS" ${end.finalidade === 'AMBOS' ? 'selected' : ''}>Entrega e Cobrança</option>
          <option value="ENTREGA" ${end.finalidade === 'ENTREGA' ? 'selected' : ''}>Entrega</option>
          <option value="COBRANCA" ${end.finalidade === 'COBRANCA' ? 'selected' : ''}>Cobrança</option>
        </select>
        <select onchange="enderecosTemporarios[${idx}].tipoResidencia = this.value" style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
          <option value="Casa" ${(end.tipoResidencia || 'Casa') === 'Casa' ? 'selected' : ''}>Casa</option>
          <option value="Apartamento" ${end.tipoResidencia === 'Apartamento' ? 'selected' : ''}>Apartamento</option>
          <option value="Comercial" ${end.tipoResidencia === 'Comercial' ? 'selected' : ''}>Comercial</option>
        </select>
        <select onchange="enderecosTemporarios[${idx}].tipoLogradouro = this.value" style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
          <option value="Rua" ${(end.tipoLogradouro || 'Rua') === 'Rua' ? 'selected' : ''}>Rua</option>
          <option value="Avenida" ${end.tipoLogradouro === 'Avenida' ? 'selected' : ''}>Avenida</option>
          <option value="Travessa" ${end.tipoLogradouro === 'Travessa' ? 'selected' : ''}>Travessa</option>
          <option value="Alameda" ${end.tipoLogradouro === 'Alameda' ? 'selected' : ''}>Alameda</option>
          <option value="Praça" ${end.tipoLogradouro === 'Praça' ? 'selected' : ''}>Praça</option>
        </select>
      </div>
      <div style="display: grid; grid-template-columns: 2.5fr 0.8fr 1.5fr 1fr; gap: 8px; margin-bottom: 8px;">
        <input type="text" placeholder="Logradouro *" value="${escaparAttr(end.logradouro)}" oninput="enderecosTemporarios[${idx}].logradouro = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <input type="text" placeholder="Número *" value="${escaparAttr(end.numero)}" oninput="enderecosTemporarios[${idx}].numero = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <input type="text" placeholder="Bairro *" value="${escaparAttr(end.bairro)}" oninput="enderecosTemporarios[${idx}].bairro = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <input type="text" placeholder="CEP * (00000-000)" maxlength="9" inputmode="numeric" value="${escaparAttr(end.cep)}" oninput="this.value = mascaraCep(this.value); enderecosTemporarios[${idx}].cep = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
      </div>
      <div style="display: grid; grid-template-columns: 1.5fr 0.7fr 1fr 2fr; gap: 8px;">
        <input type="text" placeholder="Cidade *" value="${escaparAttr(end.cidade)}" oninput="enderecosTemporarios[${idx}].cidade = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <select onchange="enderecosTemporarios[${idx}].estado = this.value" style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">${optsUf}</select>
        <input type="text" placeholder="País *" value="${escaparAttr(end.pais || 'Brasil')}" oninput="enderecosTemporarios[${idx}].pais = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <input type="text" placeholder="Observações (opcional)" value="${escaparAttr(end.observacoes)}" oninput="enderecosTemporarios[${idx}].observacoes = this.value" style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
      </div>
    `;
    container.appendChild(div);
  });
}

function adicionarCartaoPublico() {
  const primeiro = cartoesTemporarios.length === 0;
  cartoesTemporarios.push(criarCartaoVazio(primeiro));
  renderizarCartoesPublicos();
}

function removerCartaoPublico(index) {
  cartoesTemporarios.splice(index, 1);
  if (cartoesTemporarios.length > 0 && !cartoesTemporarios.some(c => c.preferencial)) {
    cartoesTemporarios[0].preferencial = true;
  }
  renderizarCartoesPublicos();
}

function definirCartaoPreferencial(index) {
  cartoesTemporarios.forEach((c, i) => { c.preferencial = (i === index); });
  renderizarCartoesPublicos();
}

function renderizarCartoesPublicos() {
  const container = document.getElementById('container-cartoes-cliente');
  if (!container) return;
  container.innerHTML = '';

  if (cartoesTemporarios.length === 0) {
    container.innerHTML = '<p style="color: #64748b; font-size: 0.84rem; margin: 4px 0;">Nenhum cartão adicionado. Clique em "+ Adicionar Cartão de Crédito" para incluir.</p>';
    return;
  }

  cartoesTemporarios.forEach((card, idx) => {
    const div = document.createElement('div');
    div.style.cssText = 'background: #f8fafc; border: 1px solid #cbd5e1; padding: 14px; border-radius: 6px;';
    div.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <strong style="color: var(--palette-navy-dark);">Cartão #${idx + 1}</strong>
          <label style="font-size: 0.8rem; color: #334155; display: inline-flex; align-items: center; gap: 4px; cursor: pointer;">
            <input type="radio" name="cartao-preferencial-pub" ${card.preferencial ? 'checked' : ''} onchange="definirCartaoPreferencial(${idx})">
            Preferencial
          </label>
        </div>
        <button type="button" onclick="removerCartaoPublico(${idx})" style="color: #b91c1c; border: none; background: none; cursor: pointer; font-weight: bold; font-size: 0.8rem;">Remover</button>
      </div>
      <div style="display: grid; grid-template-columns: 2fr 2fr 1.2fr 0.7fr; gap: 8px;">
        <input type="text" placeholder="Número do Cartão *" maxlength="23" inputmode="numeric" value="${escaparAttr(card.numero)}" oninput="this.value = mascaraCartao(this.value); cartoesTemporarios[${idx}].numero = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <input type="text" placeholder="Nome Impresso *" value="${escaparAttr(card.nomeImpresso)}" oninput="cartoesTemporarios[${idx}].nomeImpresso = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
        <select onchange="cartoesTemporarios[${idx}].bandeira = this.value" style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
          <option value="VISA" ${(card.bandeira || 'VISA').toUpperCase() === 'VISA' ? 'selected' : ''}>VISA</option>
          <option value="MASTERCARD" ${(card.bandeira || '').toUpperCase() === 'MASTERCARD' ? 'selected' : ''}>MASTERCARD</option>
          <option value="ELO" ${(card.bandeira || '').toUpperCase() === 'ELO' ? 'selected' : ''}>ELO</option>
          <option value="AMERICAN EXPRESS" ${(card.bandeira || '').toUpperCase() === 'AMERICAN EXPRESS' ? 'selected' : ''}>AMERICAN EXPRESS</option>
        </select>
        <input type="text" placeholder="CVV *" maxlength="4" inputmode="numeric" value="${escaparAttr(card.cvv)}" oninput="this.value = mascaraCvv(this.value); cartoesTemporarios[${idx}].cvv = this.value" required style="padding: 7px; border: 1px solid #cbd5e1; border-radius: 4px;">
      </div>
    `;
    container.appendChild(div);
  });
}

async function salvarFormularioCliente(e) {
  e.preventDefault();
  limparMensagens();

  const errosFormato = validarFormatoFront();
  if (errosFormato.length > 0) {
    mostrarErro('Corrija os campos abaixo antes de salvar:', errosFormato);
    return;
  }

  const telRaw = document.getElementById('cli-telefone').value.trim();
  const telNums = telRaw.replace(/\D/g, '');
  const ddd = telNums.length >= 2 ? telNums.substring(0, 2) : '';
  const numero = telNums.length >= 2 ? telNums.substring(2) : telRaw;
  const telTipo = document.getElementById('cli-tel-tipo').value || 'CELULAR';

  const cartoesPreenchidos = cartoesTemporarios.filter(
    c => (c.numero || '').trim() || (c.nomeImpresso || '').trim() || (c.cvv || '').trim()
  );

  const payloadBase = {
    nome: document.getElementById('cli-nome').value.trim(),
    email: document.getElementById('cli-email').value.trim(),
    telefone: { tipo: telTipo, ddd, numero },
    dataNascimento: document.getElementById('cli-nascimento').value,
    genero: document.getElementById('cli-genero').value,
    enderecos: enderecosTemporarios,
    cartoes: cartoesPreenchidos
  };

  try {
    if (!clienteEditandoCodigo) {
      // MODO CRIACAO (RF0021)
      const payloadNovo = {
        ...payloadBase,
        cpf: document.getElementById('cli-cpf').value.trim(),
        senha: document.getElementById('cli-senha').value,
        confirmacaoSenha: document.getElementById('cli-senha-confirma').value
      };

      const res = await fetch('/api/clientes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadNovo)
      });
      const result = await res.json();
      if (!res.ok) {
        mostrarErro(result.erro || 'Não foi possível concluir o cadastro.', result.detalhes || []);
        return;
      }

      const novoCodigo = result.cliente?.codigo || result.cliente?.id;
      localStorage.setItem('alexandria:cliente_codigo', novoCodigo);
      await carregarSeletorClientes();
      atualizarParametroUrl(novoCodigo);
      await carregarPerfilCliente(novoCodigo);
      mostrarSucesso(`Cliente cadastrado com sucesso no Supabase! Código gerado: ${novoCodigo} (RF0021 / RNF0035).`);
    } else {
      // MODO EDICAO (RF0022)
      const res = await fetch(`/api/clientes/${encodeURIComponent(clienteEditandoCodigo)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBase)
      });
      const result = await res.json();
      if (!res.ok) {
        mostrarErro(result.erro || 'Não foi possível atualizar os dados.', result.detalhes || []);
        return;
      }

      await carregarSeletorClientes();
      await carregarPerfilCliente(clienteEditandoCodigo);
      mostrarSucesso(`Dados, endereços e cartões de ${clienteEditandoCodigo} atualizados e salvos no Supabase (RF0022)!`);
    }
  } catch (err) {
    mostrarErro('Erro de comunicação com o servidor.', [err.message]);
  }
}

window.iniciarNovoCadastro = iniciarNovoCadastro;
window.mascaraCep = mascaraCep;
window.mascaraCartao = mascaraCartao;
window.mascaraCvv = mascaraCvv;
window.adicionarEnderecoPublico = adicionarEnderecoPublico;
window.removerEnderecoPublico = removerEnderecoPublico;
window.adicionarCartaoPublico = adicionarCartaoPublico;
window.removerCartaoPublico = removerCartaoPublico;
window.definirCartaoPreferencial = definirCartaoPreferencial;
