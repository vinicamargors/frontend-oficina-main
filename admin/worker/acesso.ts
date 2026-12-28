import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface Env {
  ASSETS: Fetcher;
  /** Públicas (wrangler.jsonc). */
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  API_URL: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  /** Segredo do Worker (`wrangler secret put`). */
  SUPABASE_SERVICE_KEY: string;
  /** Cofre (opcionais; sem eles a tela explica o que falta). OCI_CONFIG é o trecho que a Oracle mostra ao criar a API key. */
  OCI_CONFIG?: string;
  OCI_PRIVATE_KEY?: string;
  OCI_SECRET_OCID?: string;
}

export type Perfil = 'SUPER_ADMIN' | 'FINANCEIRO' | 'SUPORTE' | 'COMERCIAL';
export interface Membro {
  id: string;
  email: string;
  nome: string;
  perfil: Perfil;
  token: string;
}

export class Erro extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

const chaves = new Map<string, JWTVerifyGetKey>();

/** 1ª porta: o Cloudflare Access. Sem configuração ou sem o JWT dele, nada passa (falha fechada). */
export async function exigirAccess(req: Request, env: Env): Promise<void> {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) throw new Erro(503, 'Cloudflare Access ainda não configurado.');
  const jwt = req.headers.get('cf-access-jwt-assertion');
  if (!jwt) throw new Erro(403, 'Entre pelo Cloudflare Access.');
  const emissor = env.ACCESS_TEAM_DOMAIN;
  let jwks = chaves.get(emissor);
  if (!jwks) chaves.set(emissor, (jwks = createRemoteJWKSet(new URL(`${emissor}/cdn-cgi/access/certs`))));
  try {
    await jwtVerify(jwt, jwks, { issuer: emissor, audience: env.ACCESS_AUD, algorithms: ['RS256'] });
  } catch {
    throw new Erro(403, 'Sessão do Cloudflare Access inválida. Recarregue a página.');
  }
}

/** Chave nova (`sb_secret_...`) só vai em `apikey`; a legada (JWT) vai também em Authorization. */
export function cabecalhosServico(env: Env): Record<string, string> {
  const k = env.SUPABASE_SERVICE_KEY;
  if (!k) throw new Erro(503, 'Falta o segredo SUPABASE_SERVICE_KEY no Worker.');
  return k.startsWith('sb_') ? { apikey: k } : { apikey: k, authorization: `Bearer ${k}` };
}

/** 2ª porta: login do Supabase + cadastro ativo em admin_equipe. */
export async function exigirMembro(req: Request, env: Env): Promise<Membro> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
  if (!token) throw new Erro(401, 'Entre com seu e-mail e senha.');
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` } });
  if (r.status >= 500) throw new Erro(503, 'Login indisponível agora. Tente de novo.');
  if (!r.ok) throw new Erro(401, 'Sua sessão expirou. Entre de novo.');
  const { id } = (await r.json()) as { id: string };
  const [m] = await banco<Array<Omit<Membro, 'id' | 'token'> & { ativo: boolean }>>(
    env,
    `admin_equipe?select=email,nome,perfil,ativo&user_id=eq.${encodeURIComponent(id)}`,
  );
  if (!m?.ativo) throw new Erro(403, 'Esta conta não faz parte da equipe do Mecanify.');
  return { id, email: m.email, nome: m.nome, perfil: m.perfil, token };
}

/** PostgREST com a chave de serviço. */
export async function banco<T>(env: Env, caminho: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${caminho}`, {
    ...init,
    headers: { ...cabecalhosServico(env), 'content-type': 'application/json', ...(init.headers as Record<string, string>) },
  });
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { message?: string; code?: string };
    // 4xx: a mensagem do Postgres ajuda (ex.: SQL errado). 5xx: indisponível.
    throw new Erro(r.status >= 500 ? 503 : e.code === '23505' ? 409 : 400, e.message ?? 'O banco recusou a operação.');
  }
  const texto = await r.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

/** Trilha imutável. Chamada ANTES da ação: se falhar, a ação não acontece. */
export async function registrar(
  env: Env, req: Request, m: Membro, acao: string, alvo_tipo: string, alvo_id: string | null, detalhes: Record<string, unknown> = {},
): Promise<void> {
  await banco(env, 'admin_audit_logs', {
    method: 'POST',
    headers: { prefer: 'return=minimal' },
    body: JSON.stringify({
      admin_user_id: m.id, admin_email: m.email, admin_perfil: m.perfil, acao, alvo_tipo, alvo_id, detalhes,
      ip_origem: req.headers.get('cf-connecting-ip'),
    }),
  });
}
