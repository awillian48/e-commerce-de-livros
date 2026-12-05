import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import WebSocket from 'ws';

dotenv.config();

// Credenciais lidas exclusivamente de variáveis de ambiente (.env / Render). Veja .env.example.
const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseKey = (process.env.SUPABASE_KEY || '').trim();

let supabaseInstance = null;
let supabaseOnline = false;
let probePromise = Promise.resolve(false);

async function executarProbe() {
  if (!supabaseUrl || !supabaseKey) return false;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/livros?select=id&limit=1`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      signal: AbortSignal.timeout(6000)
    });
    supabaseOnline = res.ok;
    if (supabaseOnline) {
      console.log('[SUPABASE] Conexao com banco PostgreSQL (Supabase) validada e online.');
    } else {
      console.warn(`[SUPABASE] Respondeu HTTP ${res.status}. Operando com fallback localStore.`);
    }
    return supabaseOnline;
  } catch (err) {
    supabaseOnline = false;
    console.warn(`[SUPABASE] Host inacessivel/pausado (${err?.cause?.code || err?.message || 'erro'}). Operando via fallback localStore.`);
    return false;
  }
}

if (supabaseUrl && supabaseKey && supabaseUrl.startsWith('http')) {
  try {
    supabaseInstance = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false
      },
      realtime: {
        transport: WebSocket
      }
    });
    probePromise = executarProbe();
  } catch (err) {
    console.error('[SUPABASE] Falha ao inicializar cliente Supabase:', err.message);
  }
} else {
  console.log('[SUPABASE] SUPABASE_URL/SUPABASE_KEY nao configurados. Operando via fallback localStore.');
}

export function aguardarProbeSupabase() {
  return probePromise;
}

export async function revalidarConexaoSupabase() {
  if (!supabaseInstance) return false;
  probePromise = executarProbe();
  return probePromise;
}

export function isSupabaseConfigured() {
  return supabaseInstance !== null && supabaseOnline;
}

export function getSupabase() {
  return supabaseOnline ? supabaseInstance : null;
}

export default supabaseInstance;
