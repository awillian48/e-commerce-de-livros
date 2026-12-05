import supabase, { isSupabaseConfigured } from './supabaseClient.js';
import localStore from './localStore.js';

const ehUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v ?? ''));

function calcularStatusEstoque(qtd, minimo = 5) {
  const n = Number(qtd || 0);
  if (n <= 0) return 'ESGOTADO';
  if (n < Number(minimo || 5)) return 'BAIXO_ESTOQUE';
  return 'DISPONÍVEL';
}

/**
 * Converte eventual UUID legado do localStore (b1010001-...-00XX) em codigo LIV-0XX
 */
export function extrairCodigoLivroLegado(ref) {
  const s = String(ref || '').trim();
  if (/^LIV-\d+$/i.test(s)) return s.toUpperCase();
  if (s.toLowerCase().startsWith('b1010001-')) {
    const m = s.match(/(\d{2,3})$/);
    if (m) return 'LIV-' + String(parseInt(m[1], 10)).padStart(3, '0');
  }
  return null;
}

/**
 * RF0015: Consulta de livros com categoria e estoque
 */
export async function listarLivros(filtros = {}) {
  if (isSupabaseConfigured()) {
    try {
      let query = supabase
        .from('livros')
        .select('*, categorias(nome), grupos_precificacao(nome, margem_lucro), estoque(quantidade, quantidade_bloqueada, estoque_minimo, status)');

      if (filtros.status) query = query.eq('status', filtros.status);
      if (filtros.categoriaId) query = query.eq('categoria_id', filtros.categoriaId);

      const { data, error } = await Promise.race([
        query.order('titulo', { ascending: true }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Supabase')), 5000))
      ]);
      if (error) throw error;
      if (Array.isArray(data)) {
        return data.map(l => ({
          ...l,
          categoria: l.categorias?.nome || l.categoria || 'Literatura Brasileira'
        }));
      }
    } catch (err) {
      console.warn('[SUPABASE] Indisponivel para listarLivros, usando localStore:', err.message);
    }
  }
  return localStore.obterLivros(filtros);
}

/**
 * Consulta de livro especifico por ID (UUID), codigo (LIV-XXX) ou ISBN
 */
export async function buscarLivroPorId(idOuIsbn) {
  const ref = String(idOuIsbn || '').trim();
  if (isSupabaseConfigured() && ref) {
    try {
      const codigoLegado = extrairCodigoLivroLegado(ref);
      const coluna = codigoLegado ? 'codigo' : (ehUuid(ref) ? 'id' : 'isbn');
      const valor = codigoLegado || ref;

      const { data, error } = await Promise.race([
        supabase
          .from('livros')
          .select('*, categorias(nome), grupos_precificacao(nome, margem_lucro), estoque(quantidade, quantidade_bloqueada, estoque_minimo, status)')
          .eq(coluna, valor)
          .maybeSingle(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Supabase')), 5000))
      ]);
      if (!error && data) {
        return {
          ...data,
          categoria: data.categorias?.nome || data.categoria || 'Literatura Brasileira'
        };
      }
    } catch (err) {
      console.warn('[SUPABASE] Erro em buscarLivroPorId:', err.message);
    }
  }
  return localStore.buscarLivroPorId(idOuIsbn);
}

/**
 * RF0051 / RF0053: Consulta e Atualizacao de Estoque
 */
export async function obterEstoqueCompleto() {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await Promise.race([
        supabase
          .from('estoque')
          .select('*, livros(id, codigo, titulo, autor, isbn, preco_venda, status, categorias(nome))')
          .order('updated_at', { ascending: false }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Supabase')), 5000))
      ]);
      if (!error && Array.isArray(data)) return data;
    } catch (err) {
      console.warn('[SUPABASE] Erro em obterEstoqueCompleto:', err.message);
    }
  }
  return localStore.obterEstoqueCompleto();
}

export async function atualizarEstoque(livroId, quantidade, status) {
  if (isSupabaseConfigured()) {
    try {
      let alvoUuid = livroId;
      const codigoLegado = extrairCodigoLivroLegado(livroId);
      if (codigoLegado || !ehUuid(livroId)) {
        const liv = await buscarLivroPorId(livroId);
        if (liv?.id) alvoUuid = liv.id;
      }

      const updateData = { updated_at: new Date().toISOString() };
      if (quantidade !== undefined) {
        updateData.quantidade = Math.max(0, Number(quantidade));
        updateData.status = status || calcularStatusEstoque(updateData.quantidade);
      } else if (status) {
        updateData.status = status;
      }

      const { data, error } = await supabase
        .from('estoque')
        .update(updateData)
        .eq('livro_id', alvoUuid)
        .select()
        .maybeSingle();

      if (error) throw error;
      try { localStore.atualizarEstoque(livroId, quantidade, updateData.status); } catch (_) {}
      if (data) return data;
    } catch (err) {
      console.warn('[SUPABASE] Erro em atualizarEstoque:', err.message);
    }
  }
  return localStore.atualizarEstoque(livroId, quantidade, status);
}
