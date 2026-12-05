import { getSupabase } from '../data/supabaseClient.js';
import express from 'express';
import * as repo from '../data/pedidoRepository.js';
import * as R from '../domain/regrasPedido.js';
import localStore from '../data/localStore.js';

const router = express.Router();

export function responderErro(res, err) {
  if (err instanceof R.ErroNegocio) {
    return res.status(err.status).json({ erro: err.message, detalhes: err.detalhes });
  }
  console.error('Erro interno:', err);
  return res.status(500).json({ erro: 'Erro interno do servidor', mensagem: err.message });
}

const rota = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    responderErro(res, err);
  }
};

/** Clientes ativos (seletor "comprando como" do checkout). */
router.get('/clientes', rota(() => repo.listarClientesAtivos()));

/** Endereços, cartões e cupons do PERFIL do cliente (RF0035, RF0036, RF0037). */
router.get('/cliente/:codigo', rota((req) => repo.obterDadosCheckout(req.params.codigo)));

/** RF0031 / RF0032 / RN0031 — valida itens e quantidades contra o estoque disponível. */
router.post('/itens/validar', rota((req) => repo.validarItens(req.body?.itens)));

/** RF0034 — frete pelos itens selecionados e pelo endereço (id ou UF). */
router.post(
  '/frete',
  rota(async (req) => {
    const f = await repo.calcularFreteItens(req.body || {});
    return { valor: f.valor, valorCentavos: Math.round(Number(f.valor) * 100), criterio: f.criterio, regiao: f.regiao, uf: f.uf, pesoTotalKg: f.pesoTotalKg };
  })
);

/** RN0033–RN0036 — prévia do pagamento (totais, cupons, cartões, troco). Não grava. */
router.post('/pagamento/validar', rota((req) => repo.previaCheckout(req.body || {})));

/** RN0023 — valida a composição do endereço informado durante a compra. */
router.post('/endereco/validar', (req, res) => {
  const erros = R.validarEndereco(req.body);
  res.json({ valido: erros.length === 0, erros });
});

/** RN0024 / RN0025 — valida a composição do cartão e a bandeira homologada. */
router.post('/cartao/validar', (req, res) => {
  const erros = R.validarCartao(req.body);
  res.json({ valido: erros.length === 0, erros });
});

/** Limpeza automática pós/pré-testes para manter o banco limpo e sem poluição. */
router.delete('/limpeza-testes', async (req, res) => {
  try {
    const client = getSupabase();

    if (client) {
      try {
        const { data: endsTemp } = await client
          .from('enderecos')
          .select('id')
          .ilike('frase_identificadora', '%Férias%');
        if (endsTemp && endsTemp.length > 0) {
          const ids = endsTemp.map(e => e.id);
          await client.from('pedidos').update({ endereco_entrega_id: null }).in('endereco_entrega_id', ids);
          await client.from('enderecos').delete().in('id', ids);
        }
        await client.from('cartoes').delete().eq('numero', '4111 2222 3333 4444');
        await client
          .from('cupons')
          .delete()
          .or('codigo.ilike.TR-TEST-%,codigo.ilike.TR-SUPER-%,codigo.ilike.PROMO-A-%,codigo.ilike.PROMO-B-%');
        await client
          .from('cupons')
          .update({ utilizado: false })
          .in('codigo', ['PROMO10', 'PROMO20', 'TR-TROCA20', 'TR-TROCA50', 'TR-2026-88', 'TR-2026-99']);
      } catch (supaErr) {
        console.warn('[SUPABASE] Aviso na limpeza de testes:', supaErr.message);
      }
    }

    localStore.resetarParaDemonstracao();
    res.json({ ok: true, mensagem: 'Base de dados resetada e limpa para demonstração com sucesso' });
  } catch (err) {
    res.status(500).json({ ok: false, erro: err.message });
  }
});

export default router;
