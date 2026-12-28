import { execFileSync } from 'node:child_process';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env, Perfil } from '../worker/acesso';
import { diferenca, lerArquivo, mascara, trocar } from '../worker/cofre';
import { tratar } from '../worker/index';

describe('arquivo do cofre', () => {
  const ARQ = '# produção\nSUPABASE_URL=https://x.co\nA=1\nBREVO_SENDER_NAME="Oficina \\"X\\""   # nota\nA=b=c==\n\n';
  it('lê como o bash', () => {
    expect([...lerArquivo(ARQ)]).toEqual([['SUPABASE_URL', 'https://x.co'], ['A', 'b=c=='], ['BREVO_SENDER_NAME', 'Oficina "X"']]);
  });
  it('troca só a linha pedida; comentário e resto ficam iguais', () => {
    expect(trocar(ARQ, 'SUPABASE_URL', 'https://y.co')).toBe(ARQ.replace('https://x.co', 'https://y.co'));
    expect(trocar(ARQ, 'A', '9')).toBe(ARQ.replace('A=1\n', '').replace('A=b=c==', 'A=9'));
    expect(lerArquivo(trocar(ARQ, 'A', null)).has('A')).toBe(false);
    expect(trocar('A=1', 'B', '2')).toBe('A=1\nB=2\n');
  });
  it('valor malicioso não executa nada quando a VM faz source como root', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'cofre-'));
    const maus = ['$(touch INVADIU)', '`touch INVADIU`', 'x; touch INVADIU', 'x & touch INVADIU', 'x | touch INVADIU', '"$(touch INVADIU)"', '\\$(touch INVADIU)', 'a b #c', '${HOME}', '~', '!!', '*', 'p@ss&w?rd=1$2'];
    for (const v of maus) {
      const arq = join(pasta, 'env');
      writeFileSync(arq, trocar('OUTRA=1\n', 'X', v));
      const lido = execFileSync('bash', ['-c', 'set -euo pipefail; set -a; source ./env; set +a; printenv X'], { cwd: pasta }).toString().replace(/\n$/, '');
      expect(lido).toBe(v);
      expect(lerArquivo(trocar('', 'X', v)).get('X')).toBe(v);
    }
    expect(readdirSync(pasta)).toEqual(['env']);
    for (const v of ["a'; touch INVADIU; '", 'a\nPATH=/tmp', 'a\rb', 'a\u0000b']) expect(() => trocar('', 'X', v)).toThrow();
  });
  it('mascara segredo e nunca mostra segredo curto', () => {
    expect(mascara('GEMINI_API_KEY', 'AIzaSyABCDEFGH1234')).toBe('••••••••1234');
    expect(mascara('SMTP_PASS', 'curta123')).toBe('••••••••');
    expect(mascara('DESCONHECIDA', 'abc')).toBe('••••••••');
    expect(mascara('API_TAG', 'main')).toBe('main');
  });
  it('diferença entre versões só com nomes', () => {
    expect(diferenca(new Map([['A', '1'], ['B', '2'], ['D', '4']]), new Map([['A', '9'], ['C', '3'], ['D', '4']]))).toEqual([{ nome: 'A', tipo: 'muda' }, { nome: 'B', tipo: 'some' }, { nome: 'C', tipo: 'volta' }]);
  });
});

describe('API do cofre', () => {
  const OCID = 'ocid1.vaultsecret.oc1.sa-saopaulo-1.abc';
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = `${rsa.privateKey.export({ type: 'pkcs8', format: 'pem' })}\nOCI_API_KEY`;
  const BASE = 'SUPABASE_URL=https://sb.test\nSUPABASE_SERVICE_KEY=sb_secret_ATUAL_1234567\nTUNNEL_TOKEN=tunel-abcdefghijklmnop\nGEMINI_API_KEY=AIzaSEGREDO1234567\n';
  const env = {
    SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 'sb_secret_x', API_URL: 'https://api.test', ACCESS_TEAM_DOMAIN: 'https://t2.cloudflareaccess.com', ACCESS_AUD: 'aud',
    OCI_CONFIG: '[DEFAULT]\nuser=ocid1.user.u\nfingerprint=aa:bb\ntenancy=ocid1.tenancy.t\nregion=sa-saopaulo-1\nkey_file=<path>', OCI_PRIVATE_KEY: pem, OCI_SECRET_OCID: ` ${OCID}\n`,
  } as unknown as Env;
  let jwt: string, jwks: unknown, perfil: Perfil, versoes: Record<number, string>, atual: number, trilha: string[], ordem: string[], trilhaFalha: boolean, ruins: string[];

  beforeAll(async () => {
    const k = (await generateKeyPair('RS256')) as CryptoKeyPair;
    jwks = { keys: [{ ...(await exportJWK(k.publicKey)), kid: 'k', alg: 'RS256' }] };
    jwt = await new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setIssuer(env.ACCESS_TEAM_DOMAIN).setAudience('aud').setIssuedAt().setExpirationTime('5m').sign(k.privateKey);
  });
  beforeEach(() => {
    perfil = 'SUPER_ADMIN'; versoes = { 1: 'SUPABASE_URL=x\n', 2: BASE.replace('AIzaSEGREDO1234567', 'AIzaANTIGO') + 'API_TAG=main\n', 3: BASE }; atual = 3; trilha = []; ordem = []; trilhaFalha = false; ruins = [];
    vi.stubGlobal('fetch', async (alvo: string | URL | Request, init: RequestInit = {}) => {
      const u = new URL(String(alvo instanceof Request ? alvo.url : alvo));
      const h = new Headers(init.headers);
      const j = (v: unknown, status = 200, cab = {}) => new Response(JSON.stringify(v), { status, headers: cab });
      if (u.pathname.includes('/certs')) return j(jwks);
      if (u.pathname === '/auth/v1/user') return j({ id: 'u1' });
      if (u.pathname.endsWith('/admin_equipe')) return h.get('apikey') === 'sb_secret_ERRADA' ? j({}, 401) : j([{ email: 'e@x', nome: 'E', perfil, ativo: true }]);
      if (u.pathname.endsWith('/admin_audit_logs')) { if (trilhaFalha) return j({}, 500); trilha.push(String(init.body)); ordem.push('trilha'); return new Response(null, { status: 201 }); }
      if (!u.hostname.endsWith('.sa-saopaulo-1.oci.oraclecloud.com')) throw new Error(`chamada inesperada: ${u}`);
      // Confere a assinatura como a Oracle: remonta o texto a partir do que chegou.
      const a = Object.fromEntries([...h.get('authorization')!.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
      const corpo = init.body ? Buffer.from(init.body as Uint8Array) : null;
      const texto = a.headers.split(' ').map((n) => `${n}: ${n === '(request-target)' ? `${(init.method ?? 'GET').toLowerCase()} ${u.pathname}${u.search}` : n === 'host' ? u.host : n === 'content-length' ? corpo!.length : h.get(n)}`).join('\n');
      const exigidos = ['(request-target)', 'host', 'x-date', ...(corpo ? ['x-content-sha256', 'content-type', 'content-length'] : [])];
      if (a.keyId !== 'ocid1.tenancy.t/ocid1.user.u/aa:bb' || !exigidos.every((e) => a.headers.split(' ').includes(e)) || !createVerify('RSA-SHA256').update(texto).verify(rsa.publicKey, a.signature, 'base64')) { ruins.push(texto); return j({}, 401); }
      if (u.pathname.endsWith('/versions')) return j(Object.keys(versoes).map((n) => ({ versionNumber: Number(n), timeCreated: 't', stages: Number(n) === atual ? ['CURRENT'] : [] })));
      if (u.pathname.includes('/secretbundles/')) return j({ secretBundleContent: { content: Buffer.from(versoes[Number(u.searchParams.get('versionNumber'))]).toString('base64') } });
      if (init.method === 'PUT') {
        if (h.get('if-match') !== `e${atual}`) return j({}, 412);
        ordem.push('oracle');
        const d = JSON.parse(corpo!.toString());
        if (d.currentVersionNumber) atual = d.currentVersionNumber;
        else { atual = Math.max(...Object.keys(versoes).map(Number)) + 1; versoes[atual] = Buffer.from(d.secretContent.content, 'base64').toString(); }
        return j({});
      }
      return j({ currentVersionNumber: atual }, 200, { etag: `e${atual}` });
    });
  });
  const pedir = async (metodo: string, caminho: string, corpo?: unknown, e = env) => {
    const r = await tratar(new Request(`https://a.test/api${caminho}`, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'cf-access-jwt-assertion': jwt, authorization: 'Bearer x' } }), e);
    return { status: r.status, v: (await r.json()) as any };
  };

  it('só o administrador entra', async () => {
    for (const p of ['SUPORTE', 'FINANCEIRO', 'COMERCIAL'] as Perfil[]) {
      perfil = p;
      for (const [m, c] of [['GET', '/cofre'], ['POST', '/cofre/GEMINI_API_KEY/revelar'], ['PUT', '/cofre/GEMINI_API_KEY'], ['POST', '/cofre/versoes/2/voltar']]) expect((await pedir(m, c, m === 'GET' ? undefined : {})).status).toBe(403);
    }
  });
  it('a lista nunca leva o valor de um segredo', async () => {
    const r = await pedir('GET', '/cofre');
    expect(r.status).toBe(200);
    expect(ruins).toEqual([]);
    expect(JSON.stringify(r.v)).not.toMatch(/SEGREDO|ATUAL|tunel-/);
    expect(r.v.variaveis[3]).toMatchObject({ nome: 'GEMINI_API_KEY', mascara: '••••••••4567' });
  });
  it('revelar passa pela trilha, e sem trilha não revela', async () => {
    expect((await pedir('POST', '/cofre/GEMINI_API_KEY/revelar', {})).v).toEqual({ valor: 'AIzaSEGREDO1234567' });
    expect(trilha.join()).toContain('COFRE_REVELAR');
    expect(trilha.join()).not.toContain('SEGREDO1');
    trilhaFalha = true;
    const r = await pedir('POST', '/cofre/GEMINI_API_KEY/revelar', {});
    expect(r.status).toBe(503);
    expect(JSON.stringify(r.v)).not.toContain('SEGREDO');
  });
  it('trocar: trilha antes, valor fora da trilha, resto do arquivo intacto', async () => {
    expect((await pedir('PUT', '/cofre/GEMINI_API_KEY', { valor: 'NOVO-VALOR', versao: 3 })).status).toBe(200);
    expect(ordem).toEqual(['trilha', 'oracle']);
    expect(trilha.join()).not.toContain('NOVO-VALOR');
    expect(versoes[4]).toBe(BASE.replace('AIzaSEGREDO1234567', 'NOVO-VALOR'));
  });
  it.each([
    ['tela velha', 'GEMINI_API_KEY', { valor: 'x', versao: 2 }, 409], ['nome perigoso', 'LD_PRELOAD', { valor: '/tmp/x', versao: 3 }, 400], ['nome de protótipo', 'constructor', { valor: 'x', versao: 3 }, 400],
    ['remover essencial', 'TUNNEL_TOKEN', { valor: null, versao: 3 }, 400], ['quebra de linha', 'GEMINI_API_KEY', { valor: 'a\nPATH=/x', versao: 3 }, 400], ['vazio', 'GEMINI_API_KEY', { valor: ' ', versao: 3 }, 400],
    ['chave do Supabase recusada', 'SUPABASE_SERVICE_KEY', { valor: 'sb_secret_ERRADA', versao: 3 }, 400], ['versão curta', 'API_TAG', { valor: '0ad3881', versao: 3 }, 400],
  ])('recusa sem gravar: %s', async (_n, nome, corpo, status) => {
    expect((await pedir('PUT', `/cofre/${nome}`, corpo)).status).toBe(status);
    expect(ordem).toEqual([]);
    expect(atual).toBe(3);
  });
  it('voltar versão mostra só nomes e não volta para uma sem o essencial', async () => {
    expect((await pedir('GET', '/cofre/versoes/2')).v).toEqual({ versao: 3, mudancas: [{ nome: 'API_TAG', tipo: 'volta' }, { nome: 'GEMINI_API_KEY', tipo: 'muda' }] });
    expect((await pedir('POST', '/cofre/versoes/1/voltar', { versao: 3 })).status).toBe(400);
    expect(atual).toBe(3);
    expect((await pedir('POST', '/cofre/versoes/2/voltar', { versao: 3 })).status).toBe(200);
    expect(atual).toBe(2);
  });
  it('sem configurar, explica o que falta', async () => {
    const r = await pedir('GET', '/cofre', undefined, { ...env, OCI_CONFIG: undefined });
    expect(r.status).toBe(501);
    expect(r.v.erro).toContain('OCI_CONFIG');
  });
});
