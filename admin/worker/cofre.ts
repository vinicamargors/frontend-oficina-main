/**
 * Cofre: o segredo `autotec-env` do OCI Vault, que tem o .env inteiro da produção (uma variável por linha).
 * O Worker fala direto com a Oracle, com um usuário que só alcança esse segredo. Valor nenhum passa pelo Supabase ou pela trilha.
 */
import { Erro, type Env } from './acesso';

interface Variavel { grupo: string; aberta?: true; essencial?: true; aviso?: string }

/** Só estas podem ser criadas pelo painel: a VM carrega o arquivo como root, então nome livre (PATH, LD_PRELOAD...) é porta de entrada. */
export const CATALOGO: Record<string, Variavel> = {
  SUPABASE_URL: { grupo: 'Banco', aberta: true, essencial: true },
  SUPABASE_SERVICE_KEY: { grupo: 'Banco', essencial: true, aviso: 'O painel admin usa uma cópia desta chave na Cloudflare. Se for trocar, troque lá também (Worker mecanify-admin, SUPABASE_SERVICE_KEY).' },
  TUNNEL_TOKEN: { grupo: 'Servidor', essencial: true, aviso: 'Um valor errado aqui tira o app do ar para todas as oficinas.' },
  API_TAG: { grupo: 'Servidor', aberta: true, aviso: 'Fixa a versão da API. Remova para voltar a seguir a main.' },
  WEB_TAG: { grupo: 'Servidor', aberta: true, aviso: 'Fixa a versão do site. Remova para voltar a seguir a main.' },
  BOT_TAG: { grupo: 'Servidor', aberta: true, aviso: 'Fixa a versão do bot. Remova para voltar a seguir a main.' },
  GHCR_USER: { grupo: 'Servidor', aberta: true }, GHCR_READ_TOKEN: { grupo: 'Servidor' }, GIT_READ_TOKEN: { grupo: 'Servidor' },
  ALLOWED_ORIGINS: { grupo: 'Servidor', aberta: true }, FRONTEND_URL: { grupo: 'Servidor', aberta: true },
  BACKUP_DB_URL: { grupo: 'Backup' }, BACKUP_BUCKET: { grupo: 'Backup', aberta: true }, BACKUP_DRIVE_REMOTE: { grupo: 'Backup', aberta: true },
  GEMINI_API_KEY: { grupo: 'IA e bot' }, BOT_API_KEY: { grupo: 'IA e bot', essencial: true }, BOT_NUMERO: { grupo: 'IA e bot', aberta: true },
  BOT_WHATSAPP_SUPORTE: { grupo: 'IA e bot', aberta: true }, BOT_LIMITE_MSG_MIN: { grupo: 'IA e bot', aberta: true }, BOT_LIMITE_IA_DIA: { grupo: 'IA e bot', aberta: true },
  BOT_GEMINI_MODELOS: { grupo: 'IA e bot', aberta: true }, ALERTA_BOT_EMAIL: { grupo: 'IA e bot', aberta: true },
  BILLING_PROVIDER: { grupo: 'Cobrança', aberta: true }, BILLING_PLANO_TESTE: { grupo: 'Cobrança', aberta: true },
  STRIPE_SECRET_KEY: { grupo: 'Cobrança' }, STRIPE_WEBHOOK_SECRET: { grupo: 'Cobrança' }, STRIPE_RETURN_URL: { grupo: 'Cobrança', aberta: true }, STRIPE_SUCCESS_URL: { grupo: 'Cobrança', aberta: true },
  ASAAS_API_KEY: { grupo: 'Cobrança' }, ASAAS_ENV: { grupo: 'Cobrança', aberta: true }, ASAAS_WEBHOOK_TOKEN: { grupo: 'Cobrança' }, ALERTA_CANCELAMENTO_EMAIL: { grupo: 'Cobrança', aberta: true },
  FISCAL_PROVIDER: { grupo: 'Notas fiscais', aberta: true }, FISCAL_CONTADOR_SECRET: { grupo: 'Notas fiscais' }, CORVO_API_URL: { grupo: 'Notas fiscais', aberta: true }, CORVO_WEBHOOK_SECRET: { grupo: 'Notas fiscais' },
  WDAPIPLACAS_TOKEN: { grupo: 'Outros' }, AVALIACAO_SECRET: { grupo: 'Outros', aviso: 'Trocar invalida os links de avaliação já enviados.' },
  EMAIL_REMETENTE: { grupo: 'E-mail', aberta: true }, BREVO_API_KEY: { grupo: 'E-mail' }, BREVO_SENDER_EMAIL: { grupo: 'E-mail', aberta: true }, BREVO_SENDER_NAME: { grupo: 'E-mail', aberta: true },
  RESEND_API_KEY: { grupo: 'E-mail' }, SMTP_HOST: { grupo: 'E-mail', aberta: true }, SMTP_PORT: { grupo: 'E-mail', aberta: true }, SMTP_USER: { grupo: 'E-mail', aberta: true }, SMTP_PASS: { grupo: 'E-mail' },
};
export const infoDe = (nome: string): Variavel => (Object.hasOwn(CATALOGO, nome) ? CATALOGO[nome] : { grupo: 'Outros' });

// ---------- o arquivo ----------

const LINHA = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*?)\s*$/;

function semAspas(v: string): string {
  const t = v.trim();
  const m = /^'([^']*)'|^"((?:[^"\\]|\\.)*)"/.exec(t);
  if (m) return m[1] ?? m[2].replace(/\\(.)/g, '$1');
  return t.replace(/\s+#.*$/, '');
}

/** Última ocorrência vence, como no bash. */
export function lerArquivo(texto: string): Map<string, string> {
  const v = new Map<string, string>();
  for (const l of texto.split('\n')) {
    const m = LINHA.exec(l);
    if (m) v.set(m[1], semAspas(m[2]));
  }
  return v;
}

/** As VMs fazem `source` deste arquivo como root: tudo que não for texto simples vai entre aspas simples, onde o bash não executa nada. */
export function linhaSegura(nome: string, valor: string): string {
  if (/[\u0000-\u001f\u007f']/.test(valor)) throw new Erro(400, 'O valor não pode ter quebra de linha nem aspas simples.');
  return `${nome}=${/^[A-Za-z0-9_./:@%+=,-]*$/.test(valor) ? valor : `'${valor}'`}`;
}

/** Troca, cria (valor) ou remove (null) uma variável; as outras linhas e os comentários ficam iguais. */
export function trocar(texto: string, nome: string, valor: string | null): string {
  const linhas = texto.split('\n');
  const onde = linhas.flatMap((l, i) => (LINHA.exec(l)?.[1] === nome ? [i] : []));
  const nova = valor === null ? [] : [linhaSegura(nome, valor)];
  if (!onde.length) {
    while (linhas.length && !linhas[linhas.length - 1].trim()) linhas.pop();
    return [...linhas, ...nova, ''].join('\n');
  }
  return linhas.flatMap((l, i) => (i === onde[onde.length - 1] ? nova : onde.includes(i) ? [] : [l])).join('\n');
}

export function mascara(nome: string, valor: string): string {
  if (infoDe(nome).aberta) return valor;
  return valor.length >= 16 ? `••••••••${valor.slice(-4)}` : '••••••••';
}

export interface Mudanca { nome: string; tipo: 'muda' | 'volta' | 'some' }

/** O que acontece com cada variável ao trocar o arquivo `de` pelo `para`. */
export function diferenca(de: Map<string, string>, para: Map<string, string>): Mudanca[] {
  return [...new Set([...de.keys(), ...para.keys()])].sort()
    .filter((nome) => de.get(nome) !== para.get(nome))
    .map((nome) => ({ nome, tipo: !para.has(nome) ? 'some' : !de.has(nome) ? 'volta' : 'muda' }));
}

// ---------- a Oracle ----------

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(Array.from(new Uint8Array(b as ArrayBuffer), (x) => String.fromCharCode(x)).join(''));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function config(env: Env) {
  const c = Object.fromEntries((env.OCI_CONFIG ?? '').split(/\r?\n/).flatMap((l) => { const m = /^\s*(user|fingerprint|tenancy|region)\s*=\s*(\S+)/.exec(l); return m ? [[m[1], m[2]]] : []; }));
  const segredo = (env.OCI_SECRET_OCID ?? '').trim();
  if (!c.user || !c.fingerprint || !c.tenancy || !/^[a-z0-9-]+$/.test(c.region ?? '') || !env.OCI_PRIVATE_KEY || !/^ocid1\.vaultsecret\.[\w.-]+$/.test(segredo))
    throw new Erro(501, 'O cofre ainda não foi ligado: faltam os segredos OCI_CONFIG, OCI_PRIVATE_KEY e OCI_SECRET_OCID no Worker.');
  return { chaveId: `${c.tenancy}/${c.user}/${c.fingerprint}`, regiao: c.region, segredo };
}

async function assinar(env: Env, texto: string): Promise<string> {
  const m = /-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/.exec(env.OCI_PRIVATE_KEY ?? '');
  if (!m) throw new Erro(501, 'OCI_PRIVATE_KEY não é a chave .pem que a Oracle gera (BEGIN PRIVATE KEY).');
  let chave: CryptoKey;
  try {
    chave = await crypto.subtle.importKey('pkcs8', deB64(m[1].replace(/\s|\\n/g, '')), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  } catch {
    throw new Erro(501, 'OCI_PRIVATE_KEY está incompleta ou corrompida. Cole o arquivo .pem inteiro.');
  }
  return b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chave, new TextEncoder().encode(texto)));
}

async function oci(env: Env, metodo: 'GET' | 'PUT', servico: 'vaults' | 'secrets.vaults', caminho: string, dados?: unknown, etag?: string): Promise<Response> {
  const c = config(env);
  const host = `${servico}.${c.regiao}.oci.oraclecloud.com`;
  const corpo = dados === undefined ? undefined : new TextEncoder().encode(JSON.stringify(dados));
  const h: [string, string][] = [['(request-target)', `${metodo.toLowerCase()} ${caminho}`], ['host', host], ['x-date', new Date().toUTCString()]];
  if (corpo) h.push(['x-content-sha256', b64(await crypto.subtle.digest('SHA-256', corpo))], ['content-type', 'application/json'], ['content-length', String(corpo.length)]);
  const assinatura = await assinar(env, h.map(([k, v]) => `${k}: ${v}`).join('\n'));
  let r: Response;
  try {
    r = await fetch(`https://${host}${caminho}`, {
      method: metodo, body: corpo, signal: AbortSignal.timeout(15_000),
      headers: {
        ...Object.fromEntries(h.slice(2)), ...(etag ? { 'if-match': etag } : {}),
        authorization: `Signature version="1",keyId="${c.chaveId}",algorithm="rsa-sha256",headers="${h.map(([k]) => k).join(' ')}",signature="${assinatura}"`,
      },
    });
  } catch {
    throw new Erro(503, metodo === 'PUT' ? 'A Oracle não respondeu. Recarregue antes de repetir: a troca pode ter sido feita.' : 'O cofre da Oracle não respondeu. Tente de novo.');
  }
  if (r.ok) return r;
  const e = (await r.json().catch(() => ({}))) as { message?: string };
  if (r.status === 401) throw new Erro(502, 'A Oracle recusou a chave do painel. Confira OCI_CONFIG e OCI_PRIVATE_KEY.');
  if (r.status === 404) throw new Erro(502, 'A Oracle não achou o segredo ou o usuário do painel não tem permissão nele. Confira OCI_SECRET_OCID e a política.');
  if (r.status === 409 || r.status === 412) throw new Erro(409, 'O cofre mudou enquanto você editava. Recarregue e tente de novo.');
  throw new Erro(502, `A Oracle recusou: ${(e.message ?? String(r.status)).slice(0, 300)}`);
}

export interface Cofre { texto: string; versao: number; etag: string }

export async function abrir(env: Env, versao?: number): Promise<Cofre> {
  const { segredo } = config(env);
  const meta = await oci(env, 'GET', 'vaults', `/20180608/secrets/${segredo}`);
  const atual = ((await meta.json()) as { currentVersionNumber: number }).currentVersionNumber;
  const n = versao ?? atual;
  const pacote = (await (await oci(env, 'GET', 'secrets.vaults', `/20190301/secretbundles/${segredo}?versionNumber=${n}`)).json()) as { secretBundleContent: { content: string } };
  return { texto: new TextDecoder().decode(deB64(pacote.secretBundleContent.content)), versao: atual, etag: meta.headers.get('etag') ?? '' };
}

export async function gravar(env: Env, c: Cofre, texto: string): Promise<void> {
  const bytes = new TextEncoder().encode(texto);
  if (bytes.length > 25_000) throw new Erro(400, 'O cofre passaria do tamanho máximo da Oracle (25 KB).');
  await oci(env, 'PUT', 'vaults', `/20180608/secrets/${config(env).segredo}`, { secretContent: { contentType: 'BASE64', stage: 'CURRENT', content: b64(bytes) } }, c.etag);
}

export async function voltarPara(env: Env, c: Cofre, versao: number): Promise<void> {
  await oci(env, 'PUT', 'vaults', `/20180608/secrets/${config(env).segredo}`, { currentVersionNumber: versao }, c.etag);
}

export async function versoes(env: Env): Promise<{ numero: number; em: string; atual: boolean }[]> {
  const r = await oci(env, 'GET', 'vaults', `/20180608/secrets/${config(env).segredo}/versions?limit=20&sortBy=VERSION_NUMBER&sortOrder=DESC`);
  return ((await r.json()) as { versionNumber: number; timeCreated: string; stages?: string[]; timeOfDeletion?: string }[])
    .filter((v) => !v.timeOfDeletion).map((v) => ({ numero: v.versionNumber, em: v.timeCreated, atual: v.stages?.includes('CURRENT') ?? false }));
}
