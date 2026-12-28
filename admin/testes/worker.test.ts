import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tratar } from '../worker/index';
import type { Env, Perfil } from '../worker/acesso';

const REAL = '11111111-1111-4111-8111-111111111111';
const TESTE = '22222222-2222-4222-8222-222222222222';
const EU = '33333333-3333-4333-8333-333333333333';
const OUTRO = '44444444-4444-4444-8444-444444444444';
const TIME = 'https://time.cloudflareaccess.com';
const env = {
  ASSETS: { fetch: async () => new Response('tela') }, SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'sb_secret_x',
  API_URL: 'https://api.test/api/v1', ACCESS_TEAM_DOMAIN: TIME, ACCESS_AUD: 'aud-certo',
} as unknown as Env;

let chaves: CryptoKeyPair, falsas: CryptoKeyPair, jwks: unknown;
let perfil: Perfil, ativo: boolean, trilhaFalha: boolean;
let chamadas: { metodo: string; url: string; corpo: any; headers: Headers }[];

const assinar = (aud = 'aud-certo', par = chaves, iss = TIME) =>
  new SignJWT({ email: 'x@x' }).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setIssuer(iss).setAudience(aud).setIssuedAt().setExpirationTime('5m').sign(par.privateKey);

beforeAll(async () => {
  chaves = (await generateKeyPair('RS256')) as CryptoKeyPair;
  falsas = (await generateKeyPair('RS256')) as CryptoKeyPair;
  jwks = { keys: [{ ...(await exportJWK(chaves.publicKey)), kid: 'k', alg: 'RS256' }] };
});

beforeEach(() => {
  perfil = 'SUPER_ADMIN'; ativo = true; trilhaFalha = false; chamadas = [];
  vi.stubGlobal('fetch', async (alvo: string | URL | Request, init: RequestInit = {}) => {
    const url = String(alvo instanceof Request ? alvo.url : alvo);
    const j = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url.includes('/cdn-cgi/access/certs')) return j(jwks);
    if (url.endsWith('/auth/v1/user')) return new Headers(init.headers).get('authorization') === 'Bearer bom' ? j({ id: EU }) : j({}, 401);
    if (url.includes('admin_equipe?select=email')) return j([{ email: 'eu@x', nome: 'Eu', perfil, ativo }]);
    chamadas.push({ metodo: init.method ?? 'GET', url, corpo: init.body ? JSON.parse(String(init.body)) : null, headers: new Headers(init.headers) });
    if (url.includes('admin_audit_logs')) return trilhaFalha ? j({ message: 'x' }, 500) : new Response(null, { status: 201 });
    if (url.includes('empresas?select=empresa_teste')) return j([{ empresa_teste: url.includes(TESTE) }]);
    if (url.includes('admin_uso_empresas')) return j([{ nome: 'A', valor: 10, mrr: 10 }]);
    if (url.includes('admin_sql_leitura')) return j(['{"a":1}']);
    if (url.includes('/agenda') || url.includes('/clientes') || url.includes('/notas_fiscais')) return j([{ id: 1, token_hash: 'x', xml_conteudo: 'x', nome: 'n' }]);
    return j({ ok: true });
  });
});

async function pedir(metodo: string, caminho: string, { corpo, headers = {}, jwt, token = 'bom', ambiente = env }: { corpo?: unknown; headers?: Record<string, string>; jwt?: string | null; token?: string; ambiente?: Env } = {}) {
  const j = jwt === undefined ? await assinar() : jwt;
  const r = await tratar(new Request(`https://admin.test/api${caminho}`, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { ...(j ? { 'cf-access-jwt-assertion': j } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  }), ambiente);
  return { status: r.status, v: (await r.json()) as any };
}

describe('portas de entrada', () => {
  it('sem Access, com assinatura falsa ou de outra aplicação: recusa até a configuração', async () => {
    for (const jwt of [null, 'lixo', await assinar('aud-certo', falsas), await assinar('outra-aud'), await assinar('aud-certo', chaves, 'https://outro.cloudflareaccess.com')])
      expect((await pedir('GET', '/config', { jwt })).status).toBe(403);
    expect(chamadas).toEqual([]);
  });
  it('Access não configurado: tudo fechado', async () => {
    expect((await pedir('GET', '/me', { ambiente: { ...env, ACCESS_AUD: '' } })).status).toBe(503);
  });
  it('sem login, com login vencido ou fora da equipe: recusa', async () => {
    expect((await pedir('GET', '/me', { token: '' })).status).toBe(401);
    expect((await pedir('GET', '/me', { token: 'velho' })).status).toBe(401);
    ativo = false;
    expect((await pedir('GET', '/me')).status).toBe(403);
  });
  it('/config só entrega o que é público', async () => {
    expect((await pedir('GET', '/config', { token: '' })).v).toEqual({ supabaseUrl: 'https://sb.test', supabaseAnonKey: 'anon' });
  });
});

describe('perfis', () => {
  const casos: [Perfil, string, string, number][] = [
    ['SUPORTE', 'PATCH', `/oficinas/${TESTE}/assinatura`, 403], ['FINANCEIRO', 'PATCH', `/oficinas/${TESTE}/assinatura`, 200],
    ['FINANCEIRO', 'PUT', `/oficinas/${TESTE}`, 403], ['SUPORTE', 'PUT', `/oficinas/${TESTE}`, 200],
    ['COMERCIAL', 'POST', '/oficinas', 200], ['COMERCIAL', 'POST', `/oficinas/${TESTE}/usuarios`, 403], ['COMERCIAL', 'POST', `/oficinas/${TESTE}/cobranca`, 403],
    ['FINANCEIRO', 'POST', '/banco/sql', 403], ['SUPORTE', 'GET', '/banco', 403], ['COMERCIAL', 'GET', '/equipe', 403], ['SUPORTE', 'GET', '/servidores', 403], ['FINANCEIRO', 'POST', '/servidores/vm1/pedidos', 403], ['FINANCEIRO', 'GET', '/historico', 403],
  ];
  it.each(casos)('%s %s %s → %i', async (p, metodo, caminho, status) => {
    perfil = p;
    expect((await pedir(metodo, caminho, { corpo: metodo === 'GET' ? undefined : { a: 1 } })).status).toBe(status);
  });
  it('suporte não recebe valores', async () => {
    perfil = 'SUPORTE';
    expect((await pedir('GET', '/oficinas')).v).toEqual([{ nome: 'A' }]);
  });
});

describe('ações', () => {
  it('oficina real só muda destravada, e a trava é da própria oficina', async () => {
    const ir = (h: Record<string, string>) => pedir('PUT', `/oficinas/${REAL}`, { corpo: { ativo: false }, headers: h });
    expect((await ir({})).status).toBe(423);
    expect((await ir({ 'x-destravar': TESTE })).status).toBe(423);
    expect(chamadas.some((c) => c.url.startsWith(env.API_URL))).toBe(false);
    expect((await ir({ 'x-destravar': REAL })).status).toBe(200);
    expect(chamadas.at(-1)!.headers.get('authorization')).toBe('Bearer bom'); // a API recebe o login da pessoa, nunca a chave de serviço
  });
  it('SQL vai para a trilha antes de rodar; sem trilha, não roda', async () => {
    expect((await pedir('POST', '/banco/sql', { corpo: { sql: 'select 1;' } })).v).toEqual({ linhas: [{ a: 1 }], cortado: false });
    expect(chamadas.map((c) => c.url.split('/').pop())).toEqual(['admin_audit_logs', 'admin_sql_leitura']);
    expect(chamadas[1].corpo).toEqual({ p_sql: 'select 1' });
    chamadas = []; trilhaFalha = true;
    expect((await pedir('POST', '/banco/sql', { corpo: { sql: 'select 1' } })).status).toBe(503);
    expect(chamadas).toHaveLength(1);
  });
  it('explorador: lista fechada, sem hash de token, busca sem escapar do filtro', async () => {
    for (const t of ['admin_audit_logs', 'convites_equipe', 'constructor', 'pg_authid']) expect((await pedir('GET', `/banco/tabelas/${t}`)).status).toBe(404);
    expect((await pedir('GET', '/banco/tabelas/clientes?empresa=1)')).status).toBe(400);
    const r = await pedir('GET', `/banco/tabelas/clientes?busca=${encodeURIComponent('a"),id.gt.(0')}`);
    expect(r.v.linhas).toEqual([{ id: 1, nome: 'n' }]);
    expect(new URL(chamadas.at(-1)!.url).searchParams.get('or')).toMatch(/^\(nome\.ilike\."\*a +id\.gt\. +0\*",/);
  });
  it('ninguém muda o próprio acesso; plano só aceita campos conhecidos', async () => {
    expect((await pedir('PUT', `/equipe/${EU}`, { corpo: { ativo: false } })).status).toBe(400);
    expect((await pedir('PUT', `/equipe/${OUTRO}`, { corpo: { perfil: 'DEUS' } })).status).toBe(400);
    await pedir('PUT', `/planos/${OUTRO}`, { corpo: { valor_mensal: 10, id: 'x', padrao_onboarding: true } });
    expect(Object.keys(chamadas.at(-1)!.corpo).sort()).toEqual(['updated_at', 'valor_mensal']);
  });
  it('senha da equipe não entra na trilha', async () => {
    await pedir('POST', '/equipe', { corpo: { nome: 'N', email: 'n@x.com', perfil: 'SUPORTE', senha: 'segredo-bem-longo' } });
    expect(JSON.stringify(chamadas.find((c) => c.url.includes('admin_audit_logs'))!.corpo)).not.toContain('segredo');
  });
  it('servidor: só a lista fechada passa, e a trilha vem antes do pedido', async () => {
    const ir = (corpo: unknown, vm = 'vm1') => pedir('POST', `/servidores/${vm}/pedidos`, { corpo });
    for (const c of [{ acao: 'shell' }, { acao: 'constructor' }, { acao: 'reiniciar' }, { acao: 'reiniciar', alvo: 'postgres' }, { acao: 'reiniciar', alvo: 'deploy' }, { acao: 'backup', alvo: 'api' }])
      expect((await ir(c)).status).toBe(400);
    expect((await ir({ acao: 'backup' }, 'vm1%26x')).status).toBe(404);
    expect(chamadas).toEqual([]);
    expect((await ir({ acao: 'reiniciar', alvo: 'api' })).status).toBe(200);
    expect(chamadas.map((c) => c.url.split('/').pop())).toEqual(['admin_audit_logs', 'admin_vm_pedir']);
    expect(chamadas[0].corpo).toMatchObject({ acao: 'VM_REINICIAR', alvo_id: 'vm1', detalhes: { servico: 'api' } });
    chamadas = []; trilhaFalha = true;
    expect((await ir({ acao: 'reiniciar', alvo: 'api' })).status).toBe(503);
    expect(chamadas).toHaveLength(1);
  });
});
