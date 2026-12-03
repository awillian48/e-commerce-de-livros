/**
 * Livraria Alexandria - Gestão de Trocas (Admin)
 * Requisitos: RF0041, RF0042, RF0043, RF0044, RF0054, RN0042, RNF0046
 */

document.addEventListener('DOMContentLoaded', () => {
  carregarTrocasDoBanco();
  carregarClientesParaCupomAdmin();
  configurarFormCupomAdmin();
});

async function carregarTrocasDoBanco() {
  const tbody = document.getElementById('tabela-trocas-body');
  const badgePend = document.getElementById('badge-pendencias-troca');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #64748b; padding: 24px;">Carregando solicitações de troca...</td></tr>';

  try {
    const res = await fetch('/api/trocas');
    if (!res.ok) throw new Error('Falha ao buscar trocas da API');
    const trocas = await res.json();

    const pendentes = Array.isArray(trocas)
      ? trocas.filter(t => ['EM TROCA', 'TROCA AUTORIZADA', 'AUTORIZADA'].includes(String(t.status || '').toUpperCase())).length
      : 0;
    if (badgePend) {
      badgePend.textContent = `${pendentes} ${pendentes === 1 ? 'Pendência' : 'Pendências'}`;
    }

    if (!Array.isArray(trocas) || trocas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #64748b; padding: 24px;">Nenhuma solicitação de troca pendente.</td></tr>';
      return;
    }

    tbody.innerHTML = '';
    trocas.forEach(t => {
      const tr = document.createElement('tr');
      tr.dataset.trocaId = t.id;
      tr.dataset.status = t.status;

      const clienteNome = t.clientes?.nome || t.cliente_id || 'Cliente';
      const pedidoId = t.pedido_id || t.pedidos?.id || 'N/A';
      const motivo = t.motivo || 'Motivo não informado';
      const itensResumo = Array.isArray(t.itens_troca) && t.itens_troca.length > 0
        ? t.itens_troca
            .map(i => `${Number(i.quantidade || 1)}x ${i.titulo_livro || i.livro_id} (R$ ${(Number(i.preco_unitario || 0) * Number(i.quantidade || 1)).toFixed(2).replace('.', ',')})`)
            .join(', ')
        : '';

      let statusBg = '#fef3c7';
      let statusColor = '#b45309';
      let acaoBotao = '';

      const st = (t.status || '').toUpperCase();
      if (st === 'EM TROCA') {
        statusBg = '#fef3c7';
        statusColor = '#b45309';
        acaoBotao = `
          <div style="display: inline-flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end;">
            <button type="button" class="btn-autorizar-troca" onclick="autorizarTrocaAdmin('${t.id}')" style="background: #0284c7; padding: 5px 11px; border-radius: 4px; color: white; border: none; cursor: pointer; font-size: 0.78rem; font-weight: 600;">
              Autorizar Troca (RF0041)
            </button>
            <button type="button" class="btn-negar-troca" onclick="negarTrocaAdmin('${t.id}')" style="background: #dc2626; padding: 5px 11px; border-radius: 4px; color: white; border: none; cursor: pointer; font-size: 0.78rem; font-weight: 600;">
              Negar Troca
            </button>
          </div>
        `;
      } else if (st === 'TROCA AUTORIZADA' || st === 'AUTORIZADA') {
        statusBg = '#e0f2fe';
        statusColor = '#0369a1';
        acaoBotao = `<button type="button" class="btn-confirmar-recebimento-troca" onclick="confirmarRecebimentoAdmin('${t.id}')" style="background: #059669; padding: 5px 12px; border-radius: 4px; color: white; border: none; cursor: pointer; font-size: 0.78rem; font-weight: 600;">Confirmar Recebimento (RF0043)</button>`;
      } else if (st === 'TROCADO' || st === 'ITENS RECEBIDOS') {
        statusBg = '#ecfdf5';
        statusColor = '#047857';
        const cupomInfo = t.cupom_gerado?.codigo ? ` (${t.cupom_gerado.codigo})` : '';
        acaoBotao = `<span style="color: #059669; font-weight: 700; font-size: 0.82rem;">Cupom Emitido${cupomInfo} & Estoque Reentrado</span>`;
      } else if (st === 'TROCA NEGADA' || st === 'TROCA RECUSADA') {
        statusBg = '#fee2e2';
        statusColor = '#991b1b';
        acaoBotao = `<span style="color: #991b1b; font-weight: 700; font-size: 0.82rem;">Solicitação Negada</span>`;
      }

      tr.innerHTML = `
        <td style="font-weight: bold; color: var(--palette-navy-dark);">
          <span style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 3px 8px; border-radius: 4px; font-family: monospace; font-size: 0.85rem;">
            ${t.id}
          </span>
        </td>
        <td>
          <a href="/admin/pedidos.html" style="color: #0284c7; font-weight: 600; text-decoration: none;">
            #${pedidoId}
          </a>
        </td>
        <td><strong style="color: var(--palette-navy-dark);">${clienteNome}</strong></td>
        <td style="color: #475569; font-size: 0.84rem; max-width: 280px;">
          <div><strong>${motivo}</strong>${t.descricao ? ` — ${t.descricao}` : ''}</div>
          ${itensResumo ? `<small style="color: #334155; display: block; margin-top: 2px;">Itens: ${itensResumo}</small>` : ''}
          ${t.codigo_postagem ? `<small style="color: #0284c7; font-weight: 600; display: block; margin-top: 2px;">Postagem: ${t.codigo_postagem}</small>` : ''}
          ${t.motivo_negacao ? `<small style="color: #991b1b; display: block; margin-top: 2px;">Motivo recusa: ${t.motivo_negacao}</small>` : ''}
        </td>
        <td>
          <span class="pill-status" style="background: ${statusBg}; color: ${statusColor}; padding: 3px 8px; border-radius: 4px; font-weight: 600; font-size: 0.75rem;">
            ● ${t.status}
          </span>
        </td>
        <td style="text-align: right; padding-right: 18px;">
          ${acaoBotao}
        </td>
      `;
      tbody.appendChild(tr);
    });

  } catch (err) {
    console.error('Erro ao listar trocas:', err);
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #ef4444; padding: 24px;">Erro ao carregar trocas: ${err.message}</td></tr>`;
  }
}

async function autorizarTrocaAdmin(trocaId) {
  try {
    const res = await fetch(`/api/trocas/${encodeURIComponent(trocaId)}/autorizar`, {
      method: 'PUT'
    });
    if (!res.ok) throw new Error('Falha ao autorizar troca');
    const data = await res.json();
    alert(`Troca ${trocaId} AUTORIZADA com sucesso!\nCódigo de postagem reversa gerado: ${data.codigoPostagem}\nNotificação emitida para o cliente (RNF0046).`);
    await carregarTrocasDoBanco();
  } catch (err) {
    alert('Erro ao autorizar troca: ' + err.message);
  }
}

async function negarTrocaAdmin(trocaId) {
  const motivo = window.prompt('Informe o motivo da recusa da troca:', 'Produto fora dos critérios da política de devolução.');
  if (motivo === null) return;
  try {
    const res = await fetch(`/api/trocas/${encodeURIComponent(trocaId)}/negar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: motivo.trim() || 'Solicitação negada após análise administrativa.' })
    });
    if (!res.ok) throw new Error('Falha ao negar troca');
    alert(`Solicitação de troca ${trocaId} NEGADA. O cliente foi notificado e o pedido permanece como ENTREGUE.`);
    await carregarTrocasDoBanco();
  } catch (err) {
    alert('Erro ao negar troca: ' + err.message);
  }
}

async function confirmarRecebimentoAdmin(trocaId) {
  try {
    const res = await fetch(`/api/trocas/${encodeURIComponent(trocaId)}/confirmar-recebimento`, {
      method: 'PUT'
    });
    if (!res.ok) throw new Error('Falha ao confirmar recebimento');
    const data = await res.json();
    alert(`Recebimento de itens confirmado! Status alterado para TROCADO (RF0043, RN0042).\nReentrada de itens no estoque realizada (RF0054).\nCupom de troca emitido: ${data.cupomGerado?.codigo} no valor de R$ ${Number(data.cupomGerado?.valor || 0).toFixed(2)} (RF0044).`);
    await carregarTrocasDoBanco();
  } catch (err) {
    alert('Erro ao confirmar recebimento: ' + err.message);
  }
}

async function carregarClientesParaCupomAdmin() {
  const sel = document.getElementById('select-cliente-cupom-admin');
  if (!sel) return;
  try {
    const res = await fetch('/api/checkout/clientes');
    if (!res.ok) return;
    const lista = await res.json();
    sel.innerHTML = '';
    (lista || []).forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.codigo || c.id;
      opt.textContent = `${c.nome} (${c.codigo || c.id})`;
      sel.appendChild(opt);
    });
  } catch (e) {
    console.warn('Erro ao carregar clientes para emissão de cupom:', e);
  }
}

function configurarFormCupomAdmin() {
  const form = document.getElementById('form-emitir-cupom-admin');
  const feedback = document.getElementById('feedback-cupom-admin');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const clienteId = document.getElementById('select-cliente-cupom-admin')?.value;
    const codigoDigitado = document.getElementById('input-codigo-cupom-admin')?.value.trim().toUpperCase();
    const valor = parseFloat(document.getElementById('input-valor-cupom-admin')?.value || '50');
    const codigo = codigoDigitado || ('TR-ADM-' + Date.now().toString(36).toUpperCase().slice(-5));

    try {
      const res = await fetch('/api/cupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo, tipo: 'TROCA', valor, clienteId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || data.mensagem || 'Erro ao emitir cupom');

      if (feedback) {
        feedback.style.display = 'block';
        feedback.style.background = '#ecfdf5';
        feedback.style.border = '1px solid #a7f3d0';
        feedback.style.color = '#065f46';
        feedback.textContent = `Cupom de troca ${data.codigo || codigo} (R$ ${valor.toFixed(2).replace('.', ',')}) emitido com sucesso para ${clienteId}.`;
      }
      document.getElementById('input-codigo-cupom-admin').value = '';
    } catch (err) {
      if (feedback) {
        feedback.style.display = 'block';
        feedback.style.background = '#fef2f2';
        feedback.style.border = '1px solid #fecaca';
        feedback.style.color = '#991b1b';
        feedback.textContent = 'Erro ao emitir cupom: ' + err.message;
      }
    }
  });
}

window.autorizarTrocaAdmin = autorizarTrocaAdmin;
window.negarTrocaAdmin = negarTrocaAdmin;
window.confirmarRecebimentoAdmin = confirmarRecebimentoAdmin;
window.carregarTrocasDoBanco = carregarTrocasDoBanco;
