/**
 * admin.mecanify.com.br: a tela (assets) e a API do backoffice, num Worker da Cloudflare, fora da Oracle.
 * Leituras vão direto ao Supabase. Ações com regra de negócio (cobrança, oficinas, usuários) passam pela API do produto,
 * que confere o perfil de novo e grava a trilha.
 */
import { banco, cabecalhosServico, Erro, exigirAccess, exigirMembro, registrar, type Env, type Membro, type Perfil } from './acesso';
import { abrir, CATALOGO, diferenca, gravar, infoDe, lerArquivo, linhaSegura, mascara, trocar, versoes, voltarPara } from './cofre';
import { filtroBusca, limparLinha, TABELAS } from './tabelas';

interface Ctx { req: Request; env: Env; url: URL; p: string[]; m: Membro }
type Rota = [metodo: string, caminho: RegExp, perfis: Perfil[] | 'todos', acao: (c: Ctx) => Promise<unknown>];

const ID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
const VM = '([A-Za-z0-9._-]{1,64})';
const SERVICOS = ['api', 'web', 'whatsapp-bot', 'cloudflared'];
/** Lista fechada. O banco (migration 122) e o agente conferem a mesma lista. */
const PEDIDOS: Record<string, (string | null)[]> = {
  reiniciar: SERVICOS, logs: [...SERVICOS, 'deploy', 'backup', 'agente'], atualizar: [null], backup: [null],
};
const PERFIS: Perfil[] = ['SUPER_ADMIN', 'FINANCEIRO', 'SUPORTE', 'COMERCIAL'];

async function corpo(req: Request): Promise<Record<string, unknown>> {
  const t = await req.text();
  if (t.length > 100_000) throw new Erro(413, 'Dados grandes demais.');
  try {
    const v = JSON.parse(t);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* cai no erro abaixo */ }
  throw new Erro(400, 'Dados inválidos.');
}

/** Repassa à API do produto com o login da pessoa. */
async function api({ env, m }: Ctx, metodo: string, caminho: string, dados: unknown): Promise<unknown> {
  let r: Response;
  try {
    r = await fetch(`${env.API_URL}${caminho}`, {
      method: metodo,
      headers: { authorization: `Bearer ${m.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(dados),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new Erro(503, 'A API das oficinas não respondeu. Confira antes de repetir: a ação pode ter sido feita.');
  }
  const v = (await r.json().catch(() => null)) as { detail?: unknown } | null;
  if (!r.ok) throw new Erro(r.status, typeof v?.detail === 'string' ? v.detail : `A API das oficinas recusou (${r.status}).`);
  return v;
}

/** Oficina real só muda se a tela mandou o destravamento dela. */
async function destravada({ req, env }: Ctx, empresaId: string): Promise<void> {
  const [e] = await banco<{ empresa_teste: boolean }[]>(env, `empresas?select=empresa_teste&id=eq.${empresaId}`);
  if (!e) throw new Erro(404, 'Oficina não encontrada.');
  if (!e.empresa_teste && req.headers.get('x-destravar') !== empresaId) throw new Erro(423, 'Oficina em produção: destrave a edição antes.');
}

function camposPlano(d: Record<string, unknown>): Record<string, unknown> {
  const livres = ['nome', 'descricao', 'valor_mensal', 'valor_anual', 'dias_gratis', 'dias_carencia', 'max_funcionarios', 'max_notas_mes', 'max_os_mes', 'recursos', 'ativo', 'visivel_publico', 'ordem_exibicao'];
  const v = Object.fromEntries(Object.entries(d).filter(([k]) => livres.includes(k)));
  if (!Object.keys(v).length) throw new Erro(400, 'Nada para salvar.');
  return v;
}

/** Chave de serviço errada derruba o app inteiro: testa contra o banco antes de gravar. */
async function conferirSupabase(env: Env, chave: string): Promise<void> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/admin_equipe?select=user_id&limit=1`, { headers: cabecalhosServico({ ...env, SUPABASE_SERVICE_KEY: chave }) }).catch(() => null);
  if (!r || r.status >= 500) throw new Erro(503, 'Não consegui testar a chave no Supabase agora. Nada foi trocado.');
  if (!r.ok) throw new Erro(400, 'O Supabase recusou esta chave. Nada foi trocado.');
}

const rotas: Rota[] = [
  ['GET', /^\/me$/, 'todos', async ({ m }) => ({ email: m.email, nome: m.nome, perfil: m.perfil })],

  ['GET', /^\/saude$/, 'todos', async ({ env }) => {
    const medir = async (f: () => Promise<unknown>) => {
      const t = Date.now();
      try { await f(); return { ok: true, ms: Date.now() - t }; } catch { return { ok: false, ms: Date.now() - t }; }
    };
    const [produto, bd] = await Promise.all([
      medir(async () => { if (!(await fetch(`${env.API_URL}/health`, { signal: AbortSignal.timeout(6000) })).ok) throw 0; }),
      medir(() => banco(env, 'planos?select=id&limit=1', { signal: AbortSignal.timeout(6000) })),
    ]);
    return { api: produto, banco: bd };
  }],

  ['GET', /^\/oficinas$/, 'todos', async ({ env, url, m }) => {
    const mes = url.searchParams.get('mes');
    if (mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Erro(400, 'Mês inválido.');
    const linhas = await banco<Record<string, unknown>[]>(env, `rpc/admin_uso_empresas${mes ? `?p_mes=${mes}-01` : ''}`);
    return m.perfil === 'SUPORTE' ? linhas.map(({ valor: _v, mrr: _m, ...l }) => l) : linhas; // suporte não vê faturamento
  }],
  ['GET', new RegExp(`^/oficinas/${ID}$`), 'todos', async ({ env, p: [id], m }) => {
    const verPagamentos = m.perfil === 'SUPER_ADMIN' || m.perfil === 'FINANCEIRO';
    const [usuarios, pagamentos] = await Promise.all([
      banco(env, `usuarios?select=id,nome,email,telefone,cargo,ativo&empresa_id=eq.${id}&order=ativo.desc,nome`),
      verPagamentos
        ? banco(env, `assinatura_pagamentos?select=id,competencia,valor,status,pago_em,forma_pagamento,checkout_url,created_at,assinaturas!inner(empresa_id)&assinaturas.empresa_id=eq.${id}&order=created_at.desc&limit=24`)
        : null,
    ]);
    return { usuarios, pagamentos };
  }],
  ['POST', /^\/oficinas$/, ['SUPORTE', 'COMERCIAL'], async (c) => api(c, 'POST', '/admin/empresas', await corpo(c.req))],
  ['PUT', new RegExp(`^/oficinas/${ID}$`), ['SUPORTE'], async (c) => {
    await destravada(c, c.p[0]);
    return api(c, 'PUT', `/admin/empresas/${c.p[0]}`, await corpo(c.req));
  }],
  ['POST', new RegExp(`^/oficinas/${ID}/usuarios$`), ['SUPORTE'], async (c) => {
    await destravada(c, c.p[0]);
    return api(c, 'POST', `/admin/empresas/${c.p[0]}/usuarios`, await corpo(c.req));
  }],
  ['PUT', new RegExp(`^/oficinas/${ID}/usuarios/${ID}$`), ['SUPORTE'], async (c) => {
    await destravada(c, c.p[0]);
    return api(c, 'PUT', `/admin/empresas/${c.p[0]}/usuarios/${c.p[1]}`, await corpo(c.req));
  }],
  ['PATCH', new RegExp(`^/oficinas/${ID}/assinatura$`), ['FINANCEIRO'], async (c) => {
    await destravada(c, c.p[0]);
    return api(c, 'PATCH', `/admin/assinaturas/${c.p[0]}`, await corpo(c.req));
  }],
  ['POST', new RegExp(`^/oficinas/${ID}/cobranca$`), ['FINANCEIRO'], async (c) => {
    await destravada(c, c.p[0]);
    return api(c, 'POST', `/admin/assinaturas/${c.p[0]}/link-cobranca`, await corpo(c.req));
  }],

  ['GET', /^\/planos$/, 'todos', ({ env }) => banco(env, 'planos?select=*&order=ordem_exibicao')],
  ['POST', /^\/planos$/, ['FINANCEIRO'], async ({ req, env, m }) => {
    const d = await corpo(req);
    const slug = String(d.slug ?? '');
    if (!/^[a-z0-9-]{2,50}$/.test(slug)) throw new Erro(400, 'Código do plano: só letras minúsculas, números e hífen.');
    const v = { ...camposPlano(d), slug };
    await registrar(env, req, m, 'PLANO_CRIAR', 'plano', slug, v);
    return banco(env, 'planos', { method: 'POST', headers: { prefer: 'return=representation' }, body: JSON.stringify(v) });
  }],
  ['PUT', new RegExp(`^/planos/${ID}$`), ['FINANCEIRO'], async ({ req, env, m, p: [id] }) => {
    const v = camposPlano(await corpo(req));
    await registrar(env, req, m, 'PLANO_EDITAR', 'plano', id, v);
    return banco(env, `planos?id=eq.${id}`, { method: 'PATCH', headers: { prefer: 'return=representation' }, body: JSON.stringify({ ...v, updated_at: new Date().toISOString() }) });
  }],

  ['GET', /^\/equipe$/, [], ({ env }) => banco(env, 'admin_equipe?select=*&order=ativo.desc,nome')],
  ['POST', /^\/equipe$/, [], async ({ req, env, m }) => {
    const d = await corpo(req);
    const email = String(d.email ?? '').trim().toLowerCase();
    const nome = String(d.nome ?? '').trim();
    const perfil = d.perfil as Perfil;
    const senha = String(d.senha ?? '');
    if (!/^\S+@\S+\.\S+$/.test(email) || !nome || !PERFIS.includes(perfil)) throw new Erro(400, 'Preencha nome, e-mail e perfil.');
    if (senha.length < 12) throw new Erro(400, 'A senha inicial precisa ter pelo menos 12 caracteres.');
    await registrar(env, req, m, 'EQUIPE_CRIAR', 'equipe', email, { nome, perfil });
    const admin = (caminho: string, init: RequestInit) =>
      fetch(`${env.SUPABASE_URL}/auth/v1/admin/users${caminho}`, { ...init, headers: { ...cabecalhosServico(env), 'content-type': 'application/json' } });
    const r = await admin('', { method: 'POST', body: JSON.stringify({ email, password: senha, email_confirm: true }) });
    if (!r.ok) throw new Erro(r.status === 422 ? 409 : 503, r.status === 422 ? 'Este e-mail já tem login no Mecanify. Use um e-mail só da equipe.' : 'Não foi possível criar o login agora.');
    const { id } = (await r.json()) as { id: string };
    try {
      return await banco(env, 'admin_equipe', { method: 'POST', headers: { prefer: 'return=representation' }, body: JSON.stringify({ user_id: id, email, nome, perfil }) });
    } catch (e) {
      await admin(`/${id}`, { method: 'DELETE' }); // não deixa login órfão
      throw e;
    }
  }],
  ['PUT', new RegExp(`^/equipe/${ID}$`), [], async ({ req, env, m, p: [id] }) => {
    if (id === m.id) throw new Erro(400, 'Você não pode mudar o seu próprio acesso.');
    const d = await corpo(req);
    const v: Record<string, unknown> = {};
    if (d.perfil !== undefined) {
      if (!PERFIS.includes(d.perfil as Perfil)) throw new Erro(400, 'Perfil inválido.');
      v.perfil = d.perfil;
    }
    if (typeof d.ativo === 'boolean') v.ativo = d.ativo;
    if (!Object.keys(v).length) throw new Erro(400, 'Nada para salvar.');
    await registrar(env, req, m, 'EQUIPE_EDITAR', 'equipe', id, v);
    return banco(env, `admin_equipe?user_id=eq.${id}`, { method: 'PATCH', headers: { prefer: 'return=representation' }, body: JSON.stringify(v) });
  }],
  ['GET', /^\/historico$/, [], ({ env, url }) => {
    const antes = url.searchParams.get('antes');
    return banco(env, `admin_audit_logs?select=*&order=created_at.desc&limit=50${antes ? `&created_at=lt.${encodeURIComponent(antes)}` : ''}`);
  }],

  ['GET', /^\/banco$/, [], ({ env }) => banco(env, 'rpc/admin_db_telemetria')],
  ['GET', /^\/banco\/tabelas$/, [], async () => Object.entries(TABELAS).map(([nome, t]) => ({ nome, empresa: !!t.empresa }))],
  ['GET', /^\/banco\/tabelas\/(\w+)$/, [], async ({ env, url, p: [nome] }) => {
    const t = Object.hasOwn(TABELAS, nome) ? TABELAS[nome] : undefined;
    if (!t) throw new Erro(404, 'Tabela fora do explorador.');
    const pagina = Math.max(0, Math.min(10_000, Number(url.searchParams.get('pagina')) || 0));
    // uma linha a mais só para saber se existe próxima página (sem count, que é caro em audit_logs)
    const q = new URLSearchParams({ select: '*', order: `${t.ordem}.desc.nullslast`, limit: '26', offset: String(pagina * 25) });
    const empresa = url.searchParams.get('empresa');
    if (empresa && t.empresa) {
      if (!new RegExp(`^${ID}$`).test(empresa)) throw new Erro(400, 'Oficina inválida.');
      q.set('empresa_id', `eq.${empresa}`);
    }
    const f = filtroBusca(t.busca, url.searchParams.get('busca') ?? '');
    if (f) q.set('or', f);
    const linhas = await banco<Record<string, unknown>[]>(env, `${nome}?${q}`);
    return { linhas: linhas.slice(0, 25).map(limparLinha), temMais: linhas.length > 25 };
  }],
  ['POST', /^\/banco\/sql$/, [], async ({ req, env, m }) => {
    const sql = String((await corpo(req)).sql ?? '').trim().replace(/;\s*$/, '');
    if (!sql) throw new Erro(400, 'Escreva uma consulta.');
    if (sql.length > 10_000) throw new Erro(400, 'Consulta grande demais.');
    await registrar(env, req, m, 'SQL_LEITURA', 'sql', null, { sql });
    // A proteção de verdade está no banco: a função roda como `admin_leitura`, que só tem SELECT (migration 121).
    const linhas = await banco<string[]>(env, 'rpc/admin_sql_leitura', { method: 'POST', body: JSON.stringify({ p_sql: sql }) });
    return { linhas: linhas.slice(0, 100).map((l) => JSON.parse(l)), cortado: linhas.length > 100 };
  }],

  // Servidores da Oracle: o agente de cada VM (backend, deploy/agente.py) manda as métricas e busca os pedidos daqui.
  ['GET', /^\/servidores$/, [], async ({ env }) => {
    const [vms, abertos] = await Promise.all([
      banco<{ nome: string; dados: unknown; visto_em: string }[]>(env, 'admin_vms?select=nome,dados,visto_em&order=nome'),
      banco<unknown[]>(env, 'admin_vm_comandos?select=id,vm,acao,alvo,status,resultado,pedido_por,criado_em&acao=neq.logs&order=criado_em.desc&limit=10'),
    ]);
    // A idade do sinal é calculada aqui: o relógio do celular pode estar errado.
    return { vms: vms.map((v) => ({ ...v, sinal_s: Math.max(0, Math.round((Date.now() - Date.parse(v.visto_em)) / 1000)) })), acoes: abertos };
  }],
  ['GET', new RegExp(`^/servidores/${VM}/historico$`), [], ({ env, p }) =>
    banco(env, `admin_vm_historico?select=em,cpu_pct,ram_pct&vm=eq.${p[0]}&order=em.desc&limit=288`)],
  ['POST', new RegExp(`^/servidores/${VM}/pedidos$`), [], async ({ req, env, m, p }) => {
    const d = await corpo(req);
    const acao = String(d.acao ?? '');
    const alvo = d.alvo == null ? null : String(d.alvo);
    if (!Object.hasOwn(PEDIDOS, acao) || !PEDIDOS[acao].includes(alvo)) throw new Erro(400, 'Ação não permitida.');
    await registrar(env, req, m, `VM_${acao.toUpperCase()}`, 'vm', p[0], alvo ? { servico: alvo } : {});
    return { id: await banco<string>(env, 'rpc/admin_vm_pedir', { method: 'POST', body: JSON.stringify({ p_vm: p[0], p_acao: acao, p_alvo: alvo, p_por: m.email }) }) };
  }],
  ['GET', new RegExp(`^/servidores/pedidos/${ID}$`), [], async ({ env, p }) => {
    const [c] = await banco<unknown[]>(env, `admin_vm_comandos?select=id,vm,acao,alvo,status,resultado&id=eq.${p[0]}`);
    if (!c) throw new Erro(404, 'Pedido não encontrado.');
    return c;
  }],

  // Cofre (OCI Vault). A trilha guarda o nome da variável e quem mexeu; o valor, nunca.
  ['GET', /^\/cofre$/, [], async ({ env }) => {
    const c = await abrir(env);
    const v = lerArquivo(c.texto);
    return {
      versao: c.versao,
      variaveis: [...v].map(([nome, valor]) => ({ nome, mascara: mascara(nome, valor), vazia: !valor, ...infoDe(nome) })),
      disponiveis: Object.keys(CATALOGO).filter((n) => !v.has(n)).sort(),
    };
  }],
  ['POST', /^\/cofre\/([A-Za-z_][A-Za-z0-9_]{0,63})\/revelar$/, [], async ({ req, env, m, p: [nome] }) => {
    const v = lerArquivo((await abrir(env)).texto);
    if (!v.has(nome)) throw new Erro(404, 'Esta variável não está no cofre.');
    await registrar(env, req, m, 'COFRE_REVELAR', 'cofre', nome);
    return { valor: v.get(nome) };
  }],
  ['PUT', /^\/cofre\/([A-Za-z_][A-Za-z0-9_]{0,63})$/, [], async ({ req, env, m, p: [nome] }) => {
    const d = await corpo(req);
    const valor = d.valor === null ? null : typeof d.valor === 'string' ? d.valor.trim() : undefined;
    if (valor === undefined || valor === '') throw new Erro(400, 'Informe o valor novo.');
    const c = await abrir(env);
    if (d.versao !== c.versao) throw new Erro(409, 'O cofre mudou desde que você abriu a tela. Recarregue e tente de novo.');
    const existe = lerArquivo(c.texto).has(nome);
    if (!existe && (valor === null || !Object.hasOwn(CATALOGO, nome))) throw new Erro(400, 'Esta variável não é usada pelo Mecanify.');
    if (valor === null && infoDe(nome).essencial) throw new Erro(400, 'O app não funciona sem esta variável. Troque o valor em vez de remover.');
    if (/_TAG$/.test(nome) && valor && !/^(main|[0-9a-f]{40})$/.test(valor)) throw new Erro(400, 'Use o código completo da versão (40 caracteres) ou main.');
    if (valor !== null) linhaSegura(nome, valor);
    if (nome === 'SUPABASE_SERVICE_KEY' && valor) await conferirSupabase(env, valor);
    await registrar(env, req, m, valor === null ? 'COFRE_REMOVER' : existe ? 'COFRE_TROCAR' : 'COFRE_CRIAR', 'cofre', nome, { versao_anterior: c.versao });
    await gravar(env, c, trocar(c.texto, nome, valor));
    return { ok: true };
  }],
  ['GET', /^\/cofre\/versoes$/, [], ({ env }) => versoes(env)],
  ['GET', /^\/cofre\/versoes\/(\d{1,6})$/, [], async ({ env, p: [n] }) => {
    const [atual, antiga] = await Promise.all([abrir(env), abrir(env, Number(n))]);
    return { versao: atual.versao, mudancas: diferenca(lerArquivo(atual.texto), lerArquivo(antiga.texto)) };
  }],
  ['POST', /^\/cofre\/versoes\/(\d{1,6})\/voltar$/, [], async ({ req, env, m, p: [n] }) => {
    const [d, c, antiga] = [await corpo(req), await abrir(env), await abrir(env, Number(n))];
    if (d.versao !== c.versao) throw new Erro(409, 'O cofre mudou desde que você abriu a tela. Recarregue e tente de novo.');
    if (Number(n) === c.versao) throw new Erro(400, 'Esta já é a versão em uso.');
    const falta = Object.keys(CATALOGO).filter((k) => CATALOGO[k].essencial && lerArquivo(c.texto).has(k) && !lerArquivo(antiga.texto).get(k));
    if (falta.length) throw new Erro(400, `A versão ${n} não tem ${falta.join(', ')}. O app não funcionaria.`);
    await registrar(env, req, m, 'COFRE_VOLTAR', 'cofre', `versão ${n}`, { versao_anterior: c.versao });
    await voltarPara(env, c, Number(n));
    return { ok: true };
  }],
];

const SEGURANCA: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};
const json = (status: number, v: unknown) => new Response(JSON.stringify(v ?? null), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...SEGURANCA } });

export async function tratar(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
  try {
    await exigirAccess(req, env);
    const caminho = url.pathname.slice(4);
    if (caminho === '/config' && req.method === 'GET') return json(200, { supabaseUrl: env.SUPABASE_URL, supabaseAnonKey: env.SUPABASE_ANON_KEY });
    const m = await exigirMembro(req, env);
    for (const [metodo, re, perfis, acao] of rotas) {
      const achou = metodo === req.method && caminho.match(re);
      if (!achou) continue;
      if (perfis !== 'todos' && m.perfil !== 'SUPER_ADMIN' && !perfis.includes(m.perfil)) throw new Erro(403, 'Seu perfil não tem acesso a isso.');
      return json(200, await acao({ req, env, url, m, p: achou.slice(1) }));
    }
    throw new Erro(404, 'Rota não encontrada.');
  } catch (e) {
    if (e instanceof Erro) return json(e.status, { erro: e.message });
    console.error('falha inesperada', e);
    return json(500, { erro: 'Algo falhou no painel. Tente de novo.' });
  }
}

export default { fetch: tratar } satisfies ExportedHandler<Env>;
