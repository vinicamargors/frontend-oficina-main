import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Perfil = 'SUPER_ADMIN' | 'FINANCEIRO' | 'SUPORTE' | 'COMERCIAL';
export const NOME_PERFIL: Record<Perfil, string> = { SUPER_ADMIN: 'Administrador', FINANCEIRO: 'Financeiro', SUPORTE: 'Suporte', COMERCIAL: 'Comercial' };
export interface Eu { email: string; nome: string; perfil: Perfil }

export interface Oficina {
  empresa_id: string; nome: string; cnpj: string | null; email: string | null; telefone: string | null;
  ativo: boolean; empresa_teste: boolean; criada_em: string;
  plano_slug: string | null; plano_nome: string | null; status: string | null; status_efetivo: string | null; ciclo: 'MENSAL' | 'ANUAL' | null;
  /** Ausentes para o perfil Suporte. */
  valor?: number | null; mrr?: number;
  fim: string | null; cancelamento_agendado: boolean | null; limites_override: Record<string, unknown> | null;
  os_mes: number; max_os_mes: number | null; notas_mes: number; max_notas_mes: number | null;
  funcionarios: number; max_funcionarios: number | null; ia_chamadas: number; ia_tokens: number;
  ultima_os: string | null; itens_estoque: number;
}
export interface Usuario { id: string; nome: string; email: string; telefone: string | null; cargo: string; ativo: boolean }
export interface Pagamento { id: string; competencia: string; valor: number; status: string; pago_em: string | null; forma_pagamento: string | null; checkout_url: string | null; created_at: string }
export interface Plano {
  id: string; slug: string; nome: string; descricao: string | null; valor_mensal: number; valor_anual: number | null; dias_gratis: number; dias_carencia: number;
  max_funcionarios: number | null; max_notas_mes: number | null; max_os_mes: number | null; recursos: Record<string, boolean>; ativo: boolean; visivel_publico: boolean; padrao_onboarding: boolean;
}

export interface Container { servico: string; estado: string; saude?: string | null; desde?: string; reinicios?: number; imagem_de?: string; cpu?: string; ram?: string; ram_pct?: string }
export interface Servidor {
  nome: string; sinal_s: number;
  dados: {
    cpu_pct: number; carga: number[]; nucleos: number; ram_total: number; ram_usada: number; ram_pct: number;
    disco_total: number; disco_livre: number; disco_pct: number; ligada_s: number; commit: string;
    containers: Container[]; deploy: { rodando: boolean; ok: boolean }; backup: { rodando: boolean; ok: boolean; ultimo_ok: number | null };
  };
}
export interface AcaoVm { id: string; vm: string; acao: string; alvo: string | null; status: 'PENDENTE' | 'EXECUTANDO' | 'OK' | 'FALHOU'; resultado: string | null; pedido_por: string; criado_em: string }

export const RECURSOS: Record<string, string> = {
  emissao_nfe: 'Notas fiscais', bot_whatsapp: 'Bot do WhatsApp', ia_audio: 'Áudio com IA', bi_financeiro: 'Relatórios financeiros', ponto_gps: 'Ponto com GPS',
};

export class ErroApi extends Error {
  constructor(public status: number, m: string) { super(m); }
}

let cliente: SupabaseClient | null = null;

/** A configuração vem do próprio Worker, já atrás do Access. */
export async function iniciar(): Promise<SupabaseClient> {
  if (cliente) return cliente;
  const c = await pedir<{ supabaseUrl: string; supabaseAnonKey: string }>('/config', {}, null);
  cliente = createClient(c.supabaseUrl, c.supabaseAnonKey, { auth: { storageKey: 'mecanify_admin' } });
  return cliente;
}

async function pedir<T>(caminho: string, init: RequestInit, token: string | null): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${caminho}`, { ...init, redirect: 'manual', headers: { ...(init.headers as object), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.body ? { 'content-type': 'application/json' } : {}) } });
  } catch {
    throw new ErroApi(0, 'Sem conexão. Confira a internet e tente de novo.');
  }
  // Sessão do Access vencida: ele redireciona para o login em vez de responder JSON.
  if (r.type === 'opaqueredirect') throw new ErroApi(403, 'Sua sessão do Cloudflare Access venceu. Recarregue a página.');
  const v = await r.json().catch(() => null);
  if (!r.ok) throw new ErroApi(r.status, v?.erro ?? `Falha ${r.status}.`);
  return v as T;
}

export async function api<T = unknown>(caminho: string, metodo = 'GET', dados?: unknown, destravar?: string): Promise<T> {
  const { data } = await (await iniciar()).auth.getSession();
  return pedir<T>(caminho, { method: metodo, body: dados === undefined ? undefined : JSON.stringify(dados), headers: destravar ? { 'x-destravar': destravar } : {} }, data.session?.access_token ?? null);
}

/** Carrega ao montar e quando `caminho` muda; resposta atrasada de um caminho antigo é descartada. */
export function useDados<T>(caminho: string | null) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const vez = useRef(0);
  const recarregar = useCallback(async () => {
    if (!caminho) return;
    const n = ++vez.current;
    setCarregando(true);
    try {
      const v = await api<T>(caminho);
      if (n === vez.current) { setDados(v); setErro(null); }
    } catch (e) {
      if (n === vez.current) setErro((e as Error).message);
    } finally {
      if (n === vez.current) setCarregando(false);
    }
  }, [caminho]);
  useEffect(() => { void recarregar(); }, [recarregar]);
  return { dados, erro, carregando, recarregar };
}
