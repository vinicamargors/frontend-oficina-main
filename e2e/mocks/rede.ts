import type { Page, Route, Request } from '@playwright/test';
import {
  EMPRESA_ID,
  OS_BANCADA_ID,
  agendaConfig,
  calendarioAgenda,
  OS_FINALIZADA_ID,
  TOKEN_AVALIACAO,
  avaliacoes,
  assinaturaDetalhada,
  configuracoesEmpresa,
  dashboard,
  dossie,
  empresa,
  escalas,
  financeiro,
  inteligencia,
  listaClientes,
  categoriasEstoque,
  listaEstoque,
  listaOS,
  listaTransacoes,
  listaUsuarios,
  listaVeiculos,
  perfilDoCargo,
  planosCatalogo,
  pontos,
  usuarioPorId,
  usuarios,
  type Cenario,
} from './fixtures';
import { SUPABASE_URL, sessaoSupabase, usuarioDoToken } from './sessao';

export const API_URL = 'http://mock.api.local/api/v1';

export type Tela =
  | 'login'
  | 'radar'
  | 'ordens'
  | 'bancada'
  | 'clientes'
  | 'estoque'
  | 'agenda'
  | 'financeiro'
  | 'equipe'
  | 'oficina'
  | 'avaliacao'
  | 'bancadaFinalizada';

export const TELAS: Tela[] = [
  'login',
  'radar',
  'ordens',
  'bancada',
  'clientes',
  'estoque',
  'financeiro',
  'equipe',
  'oficina',
  'avaliacao',
];

/** Caminho (relativo à raiz do app) de cada tela. Os valores de `tab` vêm de src/App.tsx. */
export const CAMINHO_DA_TELA: Record<Tela, string> = {
  login: '/',
  radar: '/?tab=patio',
  ordens: '/?tab=os',
  bancada: `/?tab=os&osId=${OS_BANCADA_ID}`,
  clientes: '/?tab=clientes',
  estoque: '/?tab=estoque',
  agenda: '/?tab=agenda',
  financeiro: '/?tab=financeiro',
  equipe: '/?tab=equipe',
  oficina: '/?tab=oficina',
  avaliacao: `/?modo=avaliar&token=${TOKEN_AVALIACAO}`,
  bancadaFinalizada: `/?tab=os&osId=${OS_FINALIZADA_ID}`,
};

// ------------------------------------------------------------------ estado por página
interface Estado {
  semFixture: string[];
  bloqueadas: string[];
  /** `user_metadata` acumulado pelas chamadas `PUT /auth/v1/user` (updateUser). */
  metaConta: Record<string, unknown>;
}
const estados = new WeakMap<Page, Estado>();

/** Requisições para a API/Supabase simulados que não têm fixture (cada uma deve reprovar o teste). */
export function rotasSemFixture(page: Page): string[] {
  return estados.get(page)?.semFixture ?? [];
}

/** Falha com a URL na mensagem se alguma rota ficou sem fixture. */
export function exigirRedeCompleta(page: Page): void {
  const faltando = rotasSemFixture(page);
  if (faltando.length > 0) {
    throw new Error(`Rota sem fixture no backend simulado:\n  ${faltando.join('\n  ')}`);
  }
}

/** Hosts cujo fracasso de carregamento (abortado de propósito) não conta como erro de console. */
export function urlIgnoradaNoConsole(url: string): boolean {
  if (!url) return false;
  const { origin } = new URL(url);
  return !(origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1') || url.startsWith(API_URL) || url.startsWith(SUPABASE_URL));
}

// ------------------------------------------------------------------ roteador da API
type Handler = (ctx: { m: RegExpMatchArray; q: URLSearchParams; cenario: Cenario; req: Request }) => unknown;

/**
 * Espelha o backend (main 12760f6, core/paginacao.py): `busca` = ILIKE %termo% nos campos (sem tirar acento nem hífen da placa),
 * ordem por um campo e depois por id, envelope {items,total,skip,limit}.
 */
function paginar<T extends object>(todos: T[], q: URLSearchParams, campos: string[], ordem: string) {
  const norm = (v: unknown) => String(v ?? '').toLowerCase();
  const busca = (q.get('busca') ?? '').trim().toLowerCase();
  const lista = todos
    .filter((i) => !busca || campos.some((c) => norm((i as Record<string, unknown>)[c]).includes(busca)))
    .sort((a, b) => norm((a as Record<string, unknown>)[ordem]).localeCompare(norm((b as Record<string, unknown>)[ordem])));
  const skip = Number(q.get('skip') ?? 0);
  const limit = Number(q.get('limit') ?? 50);
  return { items: lista.slice(skip, skip + limit), total: lista.length, skip, limit };
}

const GET: Array<[RegExp, Handler]> = [
  [/^\/usuarios\/me$/, ({ req }) => usuarioPorId(usuarioDoToken(req.headers()['authorization']) ?? '') ?? perfilDoCargo('DONO')],
  [/^\/formas-pagamento\/?$/, () => ['PIX', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro', 'Boleto / Faturado', 'TED / Transferência']],
  [/^\/empresas\/?$/, () => [empresa]],
  [/^\/empresas\/[^/]+\/configuracoes$/, () => configuracoesEmpresa],
  [/^\/usuarios\/[^/]+\/equipe$/, ({ cenario }) => listaUsuarios(cenario)],
  [/^\/usuarios\/[^/]+$/, ({ cenario }) => listaUsuarios(cenario)],
  [/^\/dashboards\/[^/]+$/, ({ cenario }) => dashboard(cenario)],
  [/^\/os\/?$/, ({ q, cenario }) => listaOS(cenario, q)],
  [/^\/os\/[^/]+\/([^/]+)\/imprimir$/, ({ m, cenario }) => dossie(cenario, m[1])],
  [/^\/os\/[^/]+\/[^/]+\/historico$/, () => []],
  [/^\/fiscal-config\/[^/]+$/, () => ({
    empresa_id: EMPRESA_ID,
    nome_fantasia: empresa.nome_fantasia,
    razao_social: empresa.razao_social || empresa.nome_fantasia,
    cnpj: empresa.cnpj || '',
    inscricao_estadual: '',
    inscricao_municipal: '',
    regime_tributario: 1,
    cep: '06000000',
    logradouro: 'Rua Teste',
    numero_endereco: '100',
    complemento: '',
    bairro: 'Centro',
    cidade_ibge: '3534401',
    uf: 'SP',
    cnae_principal: '4520001',
    item_lista_servico: '14.01',
    serie_nfe: 1,
    proximo_numero_nfe: 1,
    serie_nfse: '1',
    proximo_numero_nfse: 1,
    fiscal_provider: 'mock',
    fiscal_ambiente: 'HOMOLOGACAO',
    certificado_ativo: false,
    pronto_para_emitir: false,
  })],
  [/^\/notas-fiscais\/[^/]+\/os\/[^/]+$/, () => ({})],
  [/^\/notas-fiscais\/[^/]+$/, () => ({ items: [], total: 0, skip: 0, limit: 30, resumo: { total_pecas_nfe: 0, total_servicos_nfse: 0, autorizadas: 0, pendentes_ou_rejeitadas: 0 } })],
  [/^\/clientes\/[^/]+\/paginado$/, ({ q, cenario }) => paginar(listaClientes(cenario), q, ['nome', 'telefone', 'cpf_cnpj'], 'nome')],
  [/^\/veiculos\/[^/]+\/paginado$/, ({ q, cenario }) => paginar(listaVeiculos(cenario).filter((v) => !q.get('cliente_id') || v.cliente_id === q.get('cliente_id')), q, ['placa', 'modelo', 'marca'], 'placa')],
  [/^\/agenda\/[^/]+\/config$/, () => ({ config: agendaConfig, tipos: [] })],
  [/^\/agenda\/[^/]+\/calendario$/, ({ cenario }) => calendarioAgenda(cenario)],
  [/^\/agenda\/[^/]+\/novos$/, () => ({ total: 0, eventos: [] })],
  [/^\/estoque\/[^/]+\/paginado$/, ({ q, cenario }) => paginar(listaEstoque(cenario, q.get('categoria')).itens, q, ['nome', 'codigo'], 'nome')],
  [/^\/estoque\/[^/]+\/resumo$/, ({ q, cenario }) => listaEstoque(cenario, q.get('categoria')).stats],
  [/^\/clientes\/[^/]+$/, ({ cenario }) => listaClientes(cenario)],
  [/^\/veiculos\/consulta-placa\/[^/]+$/, () => ({ marca: 'Volkswagen', modelo: 'Gol 1.0', cor: 'Prata', ano: 2014, chassi: '9BWZZZ377VT004251' })],
  [/^\/veiculos\/[^/]+$/, ({ q, cenario }) => listaVeiculos(cenario, q.get('placa'))],
  [/^\/estoque\/[^/]+$/, ({ q, cenario }) => listaEstoque(cenario, q.get('categoria'))],
  [/^\/estoque\/[^/]+\/categorias$/, ({ cenario }) => categoriasEstoque(cenario)],
  [/^\/transacoes-financeiras\/[^/]+$/, ({ q, cenario }) => listaTransacoes(cenario, q)],
  [/^\/financeiro\/inteligencia\/[^/]+$/, ({ cenario }) => inteligencia(cenario)],
  [/^\/financeiro\/[^/]+$/, ({ cenario }) => financeiro(cenario)],
  [/^\/equipe\/escalas\/[^/]+$/, ({ cenario }) => escalas(cenario)],
  [/^\/equipe\/pontos\/[^/]+\/meus-hoje$/, () => []],
  [/^\/equipe\/pontos\/[^/]+$/, ({ cenario }) => pontos(cenario)],
  [/^\/equipe\/avaliacoes\/[^/]+$/, ({ cenario }) => avaliacoes(cenario)],
  [/^\/equipe\/avaliacoes\/[^/]+\/link\/[^/]+$/, () => ({ token: TOKEN_AVALIACAO, caminho: `/?modo=avaliar&token=${TOKEN_AVALIACAO}` })],
  [/^\/equipe\/avaliar\/[^/]+$/, () => ({ cliente_nome: '', veiculo_modelo: 'Fiat Argo 1.3', veiculo_placa: 'ABC1D23', mecanico_nome: null, ja_avaliada: false, expirada: false })],
  [/^\/equipe\/folha\/[^/]+\/previa$/, ({ q }) => {
    const ativos = usuarios.filter((u) => u.ativo !== false);
    const colaboradores = ativos.map((u) => {
      const sal = u.salario_base ?? 0;
      const vt = u.vale_transporte ?? 0;
      const vr = u.vale_refeicao ?? 0;
      return {
        usuario_id: u.id,
        nome: u.nome,
        cargo: u.cargo,
        salario_base: sal,
        vale_transporte: vt,
        vale_refeicao: vr,
        comissao_servico_pct: u.comissao_servico_pct ?? 0,
        comissao_peca_pct: u.comissao_peca_pct ?? 0,
        comissao_servico: 0,
        comissao_peca: 0,
        total_comissoes: 0,
        horas_extras: 0,
        valor_horas_extras: 0,
        total_liquido: sal + vt + vr,
      };
    });
    return {
      mes_referencia: q.get('mes_referencia') ?? '11/2026',
      total_funcionarios: colaboradores.length,
      valor_total_folha: colaboradores.reduce((s, c) => s + c.total_liquido, 0),
      colaboradores,
    };
  }],
  [/^\/logs\/[^/]+$/, ({ q, cenario }) => {
    if (cenario === 'vazio') return [];
    const base = [
      {
        id: 'log-0001',
        empresa_id: EMPRESA_ID,
        tabela: 'ordens_servico',
        operacao: 'UPDATE',
        registro_id: OS_BANCADA_ID,
        usuario_id: usuarios[0].id,
        dados_antes: { status: 'ORCAMENTO' },
        dados_depois: { status: 'EXECUCAO', placa: 'ABC1D23' },
        criado_em: '2026-11-10T14:20:00Z',
      },
      {
        id: 'log-0002',
        empresa_id: EMPRESA_ID,
        tabela: 'ordens_servico',
        operacao: 'DELETE',
        registro_id: 'os-excluida-0001',
        usuario_id: usuarios[0].id,
        dados_antes: { status: 'ORCAMENTO' },
        dados_depois: { motivo_exclusao: 'Cliente desistiu do orçamento' },
        criado_em: '2026-11-09T11:05:00Z',
      },
      {
        id: 'log-0003',
        empresa_id: EMPRESA_ID,
        tabela: 'estoque',
        operacao: 'INSERT',
        registro_id: 'est-0001',
        usuario_id: usuarios[0].id,
        dados_antes: null,
        dados_depois: { nome: 'Filtro de óleo PH5949' },
        criado_em: '2026-11-08T09:15:00Z',
      },
    ];
    const tab = q.get('tabela');
    const op = q.get('operacao');
    return base.filter((l) => (!tab || l.tabela === tab) && (!op || l.operacao === op));
  }],
  [/^\/planos$/, () => planosCatalogo],
  [/^\/assinaturas\/[^/]+$/, ({ cenario }) => assinaturaDetalhada(cenario)],
  [/^\/admin\/assinaturas$/, ({ cenario }) => ({
    itens: [{ empresa, assinatura: assinaturaDetalhada(cenario).assinatura }],
    planos: planosCatalogo,
  })],
];

const hosts = (url: string) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

/**
 * Intercepta TODA a rede da página. Nada chega ao Supabase nem ao backend reais:
 *  - app em localhost (Vite): passa direto;
 *  - Supabase Auth/REST e API da oficina: respondem com fixtures; escritas ecoam o corpo e
 *    guardam a última em `window.__ultimaEscrita`;
 *  - rota conhecida sem fixture: 599 + registro que `exigirRedeCompleta` transforma em falha;
 *  - qualquer outro host externo (CEP, fontes...): `abort()`.
 */
export async function simularBackend(page: Page, cenario: Cenario): Promise<void> {
  const estado: Estado = { semFixture: [], bloqueadas: [], metaConta: {} };
  estados.set(page, estado);

  const json = (route: Route, corpo: unknown, status = 200) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' },
      body: JSON.stringify(corpo),
    });

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    const u = hosts(url);
    if (!u) return route.continue();

    // app servido pelo Vite
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return route.fallback();

    const metodo = req.method();

    // preflight CORS
    if (metodo === 'OPTIONS' && (url.startsWith(SUPABASE_URL) || url.startsWith(API_URL))) {
      return json(route, {}, 204);
    }

    // ---- Supabase
    if (url.startsWith(SUPABASE_URL)) {
      const auth = req.headers()['authorization'];
      if (u.pathname.startsWith('/auth/v1/')) {
        const cargo = usuarioPorId(usuarioDoToken(auth) ?? '')?.cargo ?? 'DONO';
        const sessao = sessaoSupabase(cargo, estado.metaConta);
        if (u.pathname.endsWith('/user') && metodo === 'PUT') {
          // updateUser: mescla `data` em user_metadata (como o Supabase) e guarda a escrita
          let corpo: { data?: Record<string, unknown> } | null = null;
          try {
            corpo = req.postDataJSON();
          } catch {
            /* sem corpo */
          }
          await page
            .evaluate((c) => {
              const w = window as unknown as { __ultimaAuthUser: unknown; __escritasAuth: unknown[] };
              w.__ultimaAuthUser = c;
              (w.__escritasAuth ??= []).push(c);
            }, corpo)
            .catch(() => {});
          estado.metaConta = { ...estado.metaConta, ...(corpo?.data ?? {}) };
          return json(route, { ...sessao.user, user_metadata: { ...sessao.user.user_metadata, ...estado.metaConta } });
        }
        if (u.pathname.endsWith('/user')) return json(route, sessao.user);
        if (u.pathname.endsWith('/logout')) return json(route, {}, 204);
        return json(route, sessao); // token, signup...
      }
      if (u.pathname.startsWith('/rest/v1/usuarios')) {
        const id = u.searchParams.get('id')?.replace(/^eq\./, '');
        const perfil = (id && usuarioPorId(id)) || usuarioPorId(usuarioDoToken(auth) ?? '') || usuarios[0];
        const objeto = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
        return json(route, objeto ? perfil : [perfil]);
      }
      estado.semFixture.push(`${metodo} ${url}`);
      return json(route, { message: `sem fixture: ${url}` }, 599);
    }

    // ---- API da oficina
    if (url.startsWith(API_URL)) {
      const caminho = u.pathname.replace(/^\/api\/v1/, '') || '/';

      if (metodo === 'GET') {
        if (/^\/logs\/[^/]+\/exportar$/.test(caminho)) {
          return route.fulfill({
            status: 200,
            contentType: 'text/plain; charset=utf-8',
            headers: { 'access-control-allow-origin': '*' },
            body: 'MECANIFY — RELATÓRIO DE AUDITORIA\n[UPDATE] ordens_servico #OS_BANCADA\n',
          });
        }
        for (const [re, h] of GET) {
          const m = caminho.match(re);
          if (m) return json(route, h({ m, q: u.searchParams, cenario, req }));
        }
        estado.semFixture.push(`GET ${url}`);
        return json(route, { detail: `sem fixture: ${url}` }, 599);
      }

      // escrita: ecoa o corpo (com um id) e guarda a última chamada
      let corpo: unknown = null;
      try {
        corpo = req.postDataJSON();
      } catch {
        /* sem corpo */
      }
      const registro = { metodo, url, caminho, corpo };
      await page.evaluate((r) => ((window as unknown as { __ultimaEscrita: unknown }).__ultimaEscrita = r), registro).catch(() => {});
      if (metodo === 'POST' && /^\/equipe\/avaliacoes\/[^/]+\/enviar\/[^/]+$/.test(caminho)) {
        const c = (corpo ?? {}) as { canal?: string };
        return json(route, {
          sucesso: true,
          canal: c.canal || 'WHATSAPP',
          caminho: `/?modo=avaliar&token=${TOKEN_AVALIACAO}`,
          expira_em: new Date(Date.now() + 7 * 86400_000).toISOString(),
          mensagem: 'Convite enviado.',
        });
      }
      // ponto: o servidor decide usuário, data, hora e raio (aqui: dentro do raio, 08:15 de hoje)
      if (metodo === 'POST' && /^\/equipe\/pontos\/[^/]+$/.test(caminho)) {
        const c = (corpo ?? {}) as { tipo?: string; latitude?: number; longitude?: number };
        return json(route, { id: 'ponto-novo-0000', empresa_id: EMPRESA_ID, usuario_id: usuarios[3].id, usuario_nome: usuarios[3].nome, data: new Date().toLocaleDateString('sv-SE'), hora: '08:15:00', tipo: c.tipo, latitude: c.latitude, longitude: c.longitude, dentro_raio: true, distancia_metros: 0 });
      }
      // categorias de estoque: o servidor normaliza o nome (maiúsculas) e, ao excluir, devolve quantos itens moveu
      if (/^\/estoque\/[^/]+\/categorias$/.test(caminho) && metodo === 'POST') {
        return json(route, { nome: String((corpo as { nome?: string } | null)?.nome ?? '').trim().toUpperCase() });
      }
      if (/^\/estoque\/[^/]+\/categorias\/[^/]+$/.test(caminho) && metodo === 'DELETE') {
        return json(route, { status: 'sucesso', itens_reclassificados: 0 });
      }
      // folha: o servidor soma salário + VT + VR dos ativos
      if (metodo === 'POST' && /^\/equipe\/folha\/[^/]+\/lancar-contas-a-pagar$/.test(caminho)) {
        const ativos = usuarios.filter((u) => u.ativo);
        const total = ativos.reduce((s, u) => s + (u.salario_base ?? 0) + (u.vale_transporte ?? 0) + (u.vale_refeicao ?? 0), 0);
        return json(route, { sucesso: true, total_funcionarios: ativos.length, valor_total_folha: total, transacao_id: 'folha-0000', mensagem: 'ok' });
      }
      if (metodo === 'POST' && /^\/assinaturas\/[^/]+\/checkout$/.test(caminho)) {
        return json(route, { client_secret: 'pi_test_mock_secret_123', checkout_url: null, payment_id: 'pi_test_mock', subscription_id: '' });
      }
      if (metodo === 'POST' && /^\/assinaturas\/[^/]+\/confirmar-pagamento$/.test(caminho)) {
        const base = assinaturaDetalhada(cenario);
        return json(route, {
          status: 'PAGO',
          ja_confirmado: false,
          plano_nome: 'PRO',
          ciclo: 'MENSAL',
          valor: 129.99,
          forma_pagamento: 'CARTAO',
          fim: '2027-01-07',
          detalhes: { ...base, assinatura: { ...base.assinatura, status: 'ATIVA', status_efetivo: 'ATIVA' } },
        });
      }
      if (metodo === 'POST' && /^\/assinaturas\/[^/]+\/confirmar-sessao$/.test(caminho)) {
        const sid = String((corpo as { session_id?: string } | null)?.session_id ?? '');
        const base = assinaturaDetalhada(cenario);
        if (sid.includes('boleto')) {
          return json(route, {
            status: 'AGUARDANDO_BOLETO',
            plano_nome: 'PRO',
            ciclo: 'MENSAL',
            valor: 129.99,
            forma_pagamento: 'BOLETO',
            boleto: {
              linha_digitavel: '23793.38128 60000.000003 00000.000400 1 84340000012999',
              pdf_url: 'https://payments.stripe.com/boleto/mock.pdf',
              hosted_url: 'https://payments.stripe.com/boleto/mock',
            },
            detalhes: base,
          });
        }
        return json(route, {
          status: 'PAGO',
          ja_confirmado: false,
          plano_nome: 'PRO',
          ciclo: 'MENSAL',
          valor: 129.99,
          forma_pagamento: 'CARTAO',
          fim: '2027-01-07',
          detalhes: { ...base, assinatura: { ...base.assinatura, status: 'ATIVA', status_efetivo: 'ATIVA' } },
        });
      }
      if (metodo === 'POST' && /^\/assinaturas\/[^/]+\/trocar-plano$/.test(caminho)) {
        return json(route, { tipo_troca: 'UPGRADE', mensagem: 'Upgrade liberado!', detalhes: assinaturaDetalhada(cenario) });
      }
      if (metodo === 'POST' && /^\/assinaturas\/[^/]+\/cancelar$/.test(caminho)) {
        const base = assinaturaDetalhada(cenario);
        return json(route, {
          alerta_enviado: true,
          detalhes: { ...base, assinatura: { ...base.assinatura, cancelamento_agendado: true, status_efetivo: 'CANCELADA' } },
        });
      }
      if (/^\/admin\/assinaturas\/[^/]+$/.test(caminho) && metodo === 'PATCH') {
        return json(route, assinaturaDetalhada(cenario));
      }
      if (metodo === 'POST' && /^\/admin\/assinaturas\/[^/]+\/link-cobranca$/.test(caminho)) {
        return json(route, { checkout_url: 'https://sandbox.asaas.com/i/avulso-teste', payment_id: 'pay_avulso' });
      }
      const eco = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? { id: 'novo-id-0000', ...(corpo as object) } : (corpo ?? { status: 'ok', detail: 'ok' });
      return json(route, eco);
    }

    // ---- fontes do Google: seguem se a rede deixar, senão o app usa a fonte do sistema
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
      if (process.env.E2E_FONTES === '1') return route.continue();
      estado.bloqueadas.push(url);
      return route.abort();
    }

    // ---- qualquer outro host externo
    estado.bloqueadas.push(url);
    return route.abort();
  });
}

// ------------------------------------------------------------------ navegação
/**
 * Abre a tela e espera ela ficar pronta: `[data-tela-pronta]` (quando o app marcar) ou o `<h1>`,
 * depois a rede ociosa, sem spinners e com as fontes resolvidas.
 */
export async function abrirTela(page: Page, tela: Tela): Promise<void> {
  await page.goto(CAMINHO_DA_TELA[tela]);
  await page.locator('[data-tela-pronta], h1').first().waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForLoadState('networkidle');
  await page.locator('progress').first().waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
