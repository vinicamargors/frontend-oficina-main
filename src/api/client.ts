import { supabase } from '../lib/supabase';
import type { ConviteEquipeInfo } from '../types';
import { hojeLocalISO } from '../lib/data';
import {
  Cliente,
  ClienteCreateInput,
  ClienteUpdateInput,
  ConsultaPlacaResponse,
  DashboardOperacional,
  Empresa,
  EstoqueCreateInput,
  EstoqueItem,
  EstoqueResumo,
  Paginado,
  EstoqueUpdateInput,
  FinanceiroResponse,
  InteligenciaFinanceiraResponse,
  OSCreateInput,
  OSDossie,
  OSItem,
  OSItemCreateInput,
  OSItemUpdateInput,
  OSPaginatedResponse,
  OSUpdateInput,
  ParametrosFolha,
  RegistroPonto,
  TransacaoCreateInput,
  TransacaoFinanceira,
  TransacoesListResponse,
  TransacaoUpdateInput,
  UltimaOS,
  Usuario,
  OnboardingRespostas,
  UsuarioCreateInput,
  UsuarioUpdateInput,
  AvaliacaoOS,
  ConfiguracoesOficina,
  EscalaFolga,
  FolhaPrevia,
  LogAuditoria,
  PlanoCatalogo,
  CicloAssinatura,
  FormaCheckoutAssinatura,
  AssinaturaDetalhadaResponse,
  ConfirmarSessaoCheckoutResponse,
  CancelarAssinaturaPayload,
  AssinaturaAdminItem,
  AgendaConfig,
  AgendarPublicoInput,
  AgendarPublicoResposta,
  NovosAgenda,
  OficinaPublica,
  StatusDiaPublico,
  AgendaConfigUpdateInput,
  TipoAtendimento,
  TipoAtendimentoInput,
  EventoAgenda,
  SessaoTV,
  SessaoTVAberta,
  EventoAgendaCreateInput,
  EventoAgendaUpdateInput,
  ChegouAgendaInput,
  ChegouAgendaResposta,
  CalendarioResposta,
  ConflitoAgenda,
  Veiculo,
  VeiculoCreateInput,
  VeiculoUpdateInput,
  OSHistoricoItem,
  EstoqueMovimentacao,
  XmlPreviewResponse,
  XmlPreviewItem,
  FiscalConfig,
  FiscalConfigUpdateInput,
  NotaFiscalItem,
  NotasFiscaisListResponse,
  PrecheckEmissaoOS,
} from '../types';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || '/api/v1'
).replace(/\/$/, '');

/** Erro devolvido pelo backend. `status` 0 = sem conexão. */
export class ApiError extends Error {
  status: number;
  /** `detail` quando o servidor o manda como objeto (ex.: 409 da agenda com `avisos`); nas demais, só `message`. */
  detail?: Record<string, unknown>;
  constructor(message: string, status: number, detail?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

/** Os avisos do 409 de criar/atualizar evento da agenda (reenviar com `forcar: true` para confirmar); null para qualquer outro erro. */
export const conflitoDaAgenda = (e: unknown): ConflitoAgenda | null =>
  e instanceof ApiError && e.status === 409 && Array.isArray(e.detail?.avisos) ? (e.detail as unknown as ConflitoAgenda) : null;

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Única porta de saída para dados: o backend. Erros 4xx/5xx sobem para a tela; nada é gravado "por fora".
 * Repete só quando a requisição provavelmente NÃO foi processada (evita gravar duas vezes):
 *  - leitura (GET): erro de rede, 502, 503 e 504;
 *  - escrita: apenas 503 (servidor acordando, a requisição não chegou ao app).
 */
// GETs idênticos em andamento viram uma só requisição (Promise.all de telas, efeito rodando 2x, etc.).
const emAndamento = new Map<string, Promise<unknown>>();

function request<T>(path: string, init?: RequestInit): Promise<T> {
  if ((init?.method || 'GET').toUpperCase() !== 'GET') return enviar<T>(path, init);
  let p = emAndamento.get(path) as Promise<T> | undefined;
  if (!p) {
    p = enviar<T>(path, init).finally(() => emAndamento.delete(path));
    emAndamento.set(path, p);
  }
  return p;
}

async function enviar<T>(path: string, init?: RequestInit): Promise<T> {
  const leitura = (init?.method || 'GET').toUpperCase() === 'GET';
  let renovouToken = false;

  for (let tentativa = 1; ; tentativa++) {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const headers = new Headers(init?.headers);
    if (!(init?.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (session?.access_token) {
      headers.set('Authorization', `Bearer ${session.access_token}`);
    }

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    } catch {
      if (leitura && tentativa < 3) {
        await esperar(1000 * tentativa);
        continue;
      }
      throw new ApiError('Não foi possível conectar ao servidor. Verifique a internet e tente de novo.', 0);
    }

    // Token expirado: renova a sessão e tenta 1 vez
    if (response.status === 401 && !renovouToken) {
      renovouToken = true;
      await esperar(150);
      await supabase.auth.refreshSession().catch(() => {});
      continue;
    }

    const naoProcessou =
      response.status === 503 || (leitura && (response.status === 502 || response.status === 504));
    if (naoProcessou && tentativa < 3) {
      await esperar(1500 * tentativa);
      continue;
    }

    if (!response.ok) {
      let detail = `Erro ${response.status} ao comunicar com o servidor.`;
      let detalheObjeto: Record<string, unknown> | undefined;
      try {
        const errBody = await response.json();
        if (errBody?.detail) {
          if (Array.isArray(errBody.detail)) {
            const msgs = errBody.detail
              .map((d: unknown) => (typeof d === 'string' ? d : (d as { msg?: string })?.msg))
              .filter(Boolean);
            detail = msgs.length > 0 ? msgs.join(' ') : JSON.stringify(errBody.detail);
          } else {
            detail =
              typeof errBody.detail === 'string' ? errBody.detail : JSON.stringify(errBody.detail);
            if (typeof errBody.detail === 'object') {
              detalheObjeto = errBody.detail;
              if (typeof errBody.detail.mensagem === 'string') detail = errBody.detail.mensagem;
            }
          }
        }
      } catch {
        // resposta sem corpo JSON
      }
      throw new ApiError(detail, response.status, detalheObjeto);
    }

    return response.json() as Promise<T>;
  }
}

const post = <T>(path: string, corpo: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(corpo) });
const put = <T>(path: string, corpo: unknown) =>
  request<T>(path, { method: 'PUT', body: JSON.stringify(corpo) });

async function requestBlob(path: string): Promise<Blob> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const headers = new Headers();
  if (session?.access_token) {
    headers.set('Authorization', `Bearer ${session.access_token}`);
  }
  const resp = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!resp.ok) {
    let detail = `Erro ${resp.status} ao baixar arquivo.`;
    try {
      const err = await resp.json();
      if (err?.detail) detail = String(err.detail);
    } catch {
      // sem json
    }
    throw new ApiError(detail, resp.status);
  }
  return resp.blob();
}

export const ITENS_POR_PAGINA_LISTA = 50;
export interface ParamsPagina {
  busca?: string;
  skip?: number;
  limit?: number;
}
function paramsPagina(p: ParamsPagina, extras: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams();
  if (p.busca?.trim()) q.set('busca', p.busca.trim());
  for (const [k, v] of Object.entries(extras)) if (v) q.set(k, v);
  q.set('skip', String(p.skip ?? 0));
  q.set('limit', String(p.limit ?? ITENS_POR_PAGINA_LISTA));
  return q.toString();
}

export type OrdenacaoOS = 'data_desc' | 'data_asc' | 'valor_desc' | 'valor_asc';

export const api = {
  // Perfil & Empresas
  getMe: () => request<Usuario>('/usuarios/me'),
  onboarding: () => post<Usuario>('/usuarios/onboarding', undefined),
  getEmpresas: (empresaId?: string) =>
    request<Empresa[]>(empresaId ? `/empresas/?empresa_id=${empresaId}` : '/empresas/'),
  // Nomes e cargos da equipe para qualquer perfil (seletor de mecânico). Sem dados de RH.
  getUsuarios: (empresaId: string) => request<Usuario[]>(`/usuarios/${empresaId}/equipe`),

  // Dashboard Operacional — últimos 30 dias & veículos no pátio
  getDashboardOperacional: (empresaId: string) =>
    request<DashboardOperacional>(`/dashboards/${empresaId}`),

  // Ordens de Serviço com paginação, filtros, faixa de valor e ordenação
  listarOS: (params: {
    empresaId: string;
    status?: string;
    search?: string;
    dataInicio?: string;
    dataFim?: string;
    valorMin?: number | null;
    valorMax?: number | null;
    ordenacao?: OrdenacaoOS;
    skip?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams({
      empresa_id: params.empresaId,
      skip: String(params.skip ?? 0),
      limit: String(params.limit ?? 50),
      ordenacao: params.ordenacao || 'data_desc',
    });
    const termo = params.search?.trim();
    if (params.status) q.set('status', params.status);
    if (termo) q.set('search', termo);
    if (params.dataInicio) q.set('data_inicio', params.dataInicio);
    if (params.dataFim) q.set('data_fim', params.dataFim);
    if (params.valorMin != null && !Number.isNaN(params.valorMin)) q.set('valor_min', String(params.valorMin));
    if (params.valorMax != null && !Number.isNaN(params.valorMax)) q.set('valor_max', String(params.valorMax));
    return request<OSPaginatedResponse>(`/os/?${q.toString()}`);
  },

  // O backend reaproveita o orçamento aberto do veículo (últimos 90 dias) e devolve `reaproveitada: true`.
  criarOS: (dados: OSCreateInput) =>
    post<{ id: string; reaproveitada?: boolean; data_abertura?: string }>('/os/', dados),

  atualizarOS: (empresaId: string, osId: string, dados: OSUpdateInput) =>
    put<Record<string, unknown>>(`/os/${empresaId}/${osId}`, dados),

  deletarOS: (empresaId: string, osId: string, motivoExclusao: string) =>
    request<{ status: string; detail: string }>(
      `/os/${empresaId}/${osId}?motivo_exclusao=${encodeURIComponent(motivoExclusao)}`,
      { method: 'DELETE' }
    ),

  obterDossieOS: (empresaId: string, osId: string) =>
    request<OSDossie>(`/os/${empresaId}/${osId}/imprimir`),

  // Estoque e totais da OS são ajustados pelo backend (baixa, estorno e recálculo)
  adicionarItensOSLote: (empresaId: string, osId: string, itens: OSItemCreateInput[]) =>
    post<OSItem[]>(`/os/${empresaId}/${osId}/itens/lote`, itens),

  atualizarItemOS: (empresaId: string, osId: string, itemId: string, item: OSItemUpdateInput) =>
    put<OSItem>(`/os/${empresaId}/${osId}/itens/${itemId}`, item),

  removerItemOS: (empresaId: string, osId: string, itemId: string) =>
    request<{ status: string; detail: string }>(`/os/${empresaId}/${osId}/itens/${itemId}`, {
      method: 'DELETE',
    }),

  // Clientes & Veículos & Estoque
  // Listas paginadas no servidor (50 por página): busca, total e ordem vêm de lá
  listarClientesPaginado: (empresaId: string, p: ParamsPagina = {}) =>
    request<Paginado<Cliente>>(`/clientes/${empresaId}/paginado?${paramsPagina(p)}`),

  listarVeiculosPaginado: (empresaId: string, p: ParamsPagina & { clienteId?: string } = {}) =>
    request<Paginado<Veiculo>>(`/veiculos/${empresaId}/paginado?${paramsPagina(p, { cliente_id: p.clienteId })}`),

  listarEstoquePaginado: (
    empresaId: string,
    p: ParamsPagina & { categoria?: string; filtroSaldo?: 'todos' | 'em_estoque' | 'zerados' } = {}
  ) =>
    request<Paginado<EstoqueItem>>(
      `/estoque/${empresaId}/paginado?${paramsPagina(p, {
        categoria: p.categoria,
        filtro_saldo: p.filtroSaldo,
      })}`
    ),

  obterResumoEstoque: (empresaId: string, categoria?: string) =>
    request<EstoqueResumo>(`/estoque/${empresaId}/resumo${categoria ? `?categoria=${encodeURIComponent(categoria)}` : ''}`),

  criarCliente: (dados: ClienteCreateInput) => post<Cliente>('/clientes/', dados),

  atualizarCliente: (empresaId: string, clienteId: string, dados: ClienteUpdateInput) =>
    put<Cliente>(`/clientes/${empresaId}/${clienteId}`, dados),

  criarVeiculo: (dados: VeiculoCreateInput) =>
    post<Veiculo>('/veiculos/', { ...dados, placa: dados.placa.toUpperCase().trim() }),

  atualizarVeiculo: (empresaId: string, veiculoId: string, dados: VeiculoUpdateInput) =>
    put<Veiculo>(`/veiculos/${empresaId}/${veiculoId}`, {
      ...dados,
      ...(dados.placa ? { placa: dados.placa.toUpperCase().trim() } : {}),
    }),

  listarHistoricoOS: async (params: {
    empresaId: string;
    clienteId?: string;
    veiculoId?: string;
  }): Promise<UltimaOS[]> => {
    const q = new URLSearchParams({ empresa_id: params.empresaId, limit: '500' });
    if (params.clienteId) q.set('cliente_id', params.clienteId);
    if (params.veiculoId) q.set('veiculo_id', params.veiculoId);
    return (await request<OSPaginatedResponse>(`/os/?${q.toString()}`)).items;
  },

  consultarPlaca: (placa: string) =>
    request<ConsultaPlacaResponse>(
      `/veiculos/consulta-placa/${encodeURIComponent(placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}`
    ),

  // Categorias da oficina (servidor): padrão + criadas + as que os itens usam
  listarCategoriasEstoque: (empresaId: string) => request<string[]>(`/estoque/${empresaId}/categorias`),

  criarCategoriaEstoque: (empresaId: string, nome: string) =>
    post<{ nome: string }>(`/estoque/${empresaId}/categorias`, { nome }),

  // Os itens da categoria vão para DIVERSOS no próprio servidor
  excluirCategoriaEstoque: (empresaId: string, nome: string) =>
    request<{ status: string; itens_reclassificados: number }>(
      `/estoque/${empresaId}/categorias/${encodeURIComponent(nome)}`,
      { method: 'DELETE' }
    ),

  criarItemEstoque: (dados: EstoqueCreateInput) =>
    post<EstoqueItem>('/estoque/', {
      ...dados,
      nome: dados.nome.trim(),
      categoria: dados.categoria.toUpperCase().trim(),
      ...(dados.codigo ? { codigo: dados.codigo.toUpperCase().trim() } : {}),
    }),

  atualizarItemEstoque: (empresaId: string, itemId: string, dados: EstoqueUpdateInput) =>
    put<EstoqueItem>(`/estoque/${empresaId}/${itemId}`, {
      ...dados,
      ...(dados.nome ? { nome: dados.nome.trim() } : {}),
      ...(dados.categoria ? { categoria: dados.categoria.toUpperCase().trim() } : {}),
      ...(dados.codigo !== undefined
        ? { codigo: dados.codigo ? dados.codigo.toUpperCase().trim() : null }
        : {}),
    }),

  ajustarEstoque: (empresaId: string, itemId: string, tipo: 'entrada' | 'saida', quantidade: number) =>
    request<EstoqueItem>(`/estoque/${empresaId}/${itemId}/ajustar`, {
      method: 'PATCH',
      body: JSON.stringify({ tipo, quantidade }),
    }),

  deletarItemEstoque: (empresaId: string, itemId: string) =>
    request<{ status: string; detail: string }>(`/estoque/${empresaId}/${itemId}`, {
      method: 'DELETE',
    }),

  // Transações Financeiras (Contas a Pagar e Receitas Avulsas)
  listarTransacoesFinanceiras: (
    empresaId: string,
    params?: {
      tipo?: 'DESPESA' | 'RECEITA';
      status?: string;
      dataInicial?: string;
      dataFinal?: string;
    }
  ) => {
    const q = new URLSearchParams();
    if (params?.tipo) q.set('tipo', params.tipo);
    if (params?.status) q.set('status', params.status);
    if (params?.dataInicial) q.set('data_inicial', params.dataInicial);
    if (params?.dataFinal) q.set('data_final', params.dataFinal);
    return request<TransacoesListResponse>(
      `/transacoes-financeiras/${empresaId}${q.toString() ? `?${q.toString()}` : ''}`
    );
  },

  criarTransacaoFinanceira: (dados: TransacaoCreateInput) =>
    post<TransacaoFinanceira>('/transacoes-financeiras/', dados),

  atualizarTransacaoFinanceira: (empresaId: string, id: string, dados: TransacaoUpdateInput) =>
    put<TransacaoFinanceira>(`/transacoes-financeiras/${empresaId}/${id}`, dados),

  liquidarTransacaoFinanceira: (empresaId: string, id: string, formaPagamento?: string) =>
    request<TransacaoFinanceira>(`/transacoes-financeiras/${empresaId}/${id}/liquidar`, {
      method: 'PATCH',
      body: JSON.stringify({
        data_liquidacao: hojeLocalISO(),
        forma_pagamento: formaPagamento,
      }),
    }),

  deletarTransacaoFinanceira: (empresaId: string, id: string) =>
    request<{ status: string; detail: string }>(`/transacoes-financeiras/${empresaId}/${id}`, {
      method: 'DELETE',
    }),

  // Módulo de Inteligência & DRE
  obterDadosFinanceiros: (empresaId: string, dataInicial?: string, dataFinal?: string) => {
    const q = new URLSearchParams();
    if (dataInicial) q.set('data_inicial', dataInicial);
    if (dataFinal) q.set('data_final', dataFinal);
    return request<FinanceiroResponse>(`/financeiro/${empresaId}${q.toString() ? `?${q.toString()}` : ''}`);
  },

  obterInteligenciaFinanceira: (empresaId: string, dataInicial?: string, dataFinal?: string) => {
    const q = new URLSearchParams();
    if (dataInicial) q.set('data_inicial', dataInicial);
    if (dataFinal) q.set('data_final', dataFinal);
    return request<InteligenciaFinanceiraResponse>(
      `/financeiro/inteligencia/${empresaId}${q.toString() ? `?${q.toString()}` : ''}`
    );
  },

  // Equipe, RH e Usuários — RH (salário, comissões, vales) só sai pelo backend, que exige DONO/master.
  listarUsuarios: (empresaId: string) => request<Usuario[]>(`/usuarios/${empresaId}`),

  criarUsuario: (dados: UsuarioCreateInput) => post<Usuario>(`/usuarios/${dados.empresa_id}`, dados),

  atualizarUsuario: (empresaId: string, usuarioId: string, dados: UsuarioUpdateInput) =>
    put<Usuario>(`/usuarios/${empresaId}/${usuarioId}`, dados),

  desativarUsuario: async (empresaId: string, usuarioId: string): Promise<void> => {
    await request<{ status: string; detail: string }>(`/usuarios/${empresaId}/${usuarioId}`, {
      method: 'DELETE',
    });
  },

  reativarUsuario: async (empresaId: string, usuarioId: string): Promise<void> => {
    await request<{ status: string; detail: string }>(`/usuarios/${empresaId}/${usuarioId}/reativar`, {
      method: 'PATCH',
    });
  },

  // Parâmetros da Folha (ficam em configuracoes_empresa, no servidor)
  obterParametrosFolha: async (empresaId: string): Promise<ParametrosFolha> => {
    const cfg = await request<Record<string, any>>(`/empresas/${empresaId}/configuracoes`);
    return {
      dia_pagamento: cfg.dia_pagamento_folha ?? PARAMETROS_FOLHA_PADRAO.dia_pagamento,
      dia_adiantamento: cfg.dia_adiantamento_folha ?? PARAMETROS_FOLHA_PADRAO.dia_adiantamento,
      comissao_global_servico_pct:
        cfg.comissao_global_servico_pct ?? PARAMETROS_FOLHA_PADRAO.comissao_global_servico_pct,
      comissao_global_peca_pct:
        cfg.comissao_global_peca_pct ?? PARAMETROS_FOLHA_PADRAO.comissao_global_peca_pct,
      paga_hora_extra_padrao:
        cfg.paga_hora_extra_padrao ?? PARAMETROS_FOLHA_PADRAO.paga_hora_extra_padrao,
      valor_hora_extra_padrao:
        cfg.valor_hora_extra_padrao ?? PARAMETROS_FOLHA_PADRAO.valor_hora_extra_padrao,
    };
  },

  salvarParametrosFolha: async (empresaId: string, p: ParametrosFolha): Promise<void> => {
    await put(`/empresas/${empresaId}/configuracoes`, {
      dia_pagamento_folha: p.dia_pagamento,
      dia_adiantamento_folha: p.dia_adiantamento,
      comissao_global_servico_pct: p.comissao_global_servico_pct,
      comissao_global_peca_pct: p.comissao_global_peca_pct,
      paga_hora_extra_padrao: p.paga_hora_extra_padrao,
      valor_hora_extra_padrao: p.valor_hora_extra_padrao,
    });
  },

  // Montador de Escalas e Calendário de Férias
  listarEscalasFolgas: (empresaId: string) => request<EscalaFolga[]>(`/equipe/escalas/${empresaId}`),

  salvarEscalaFolga: (dados: Omit<EscalaFolga, 'id'>) =>
    post<EscalaFolga>(`/equipe/escalas/${dados.empresa_id}`, dados),

  deletarEscalaFolga: async (empresaId: string, id: string): Promise<void> => {
    await request(`/equipe/escalas/${empresaId}/${id}`, { method: 'DELETE' });
  },

  // Agenda. Config e tipos: só DONO/master grava; o 409 de eventos chega como ApiError com `detail.avisos` (ver conflitoDaAgenda).
  agendaConfig: (empresaId: string) =>
    request<{ config: AgendaConfig; tipos: TipoAtendimento[] }>(`/agenda/${empresaId}/config`),

  salvarAgendaConfig: (empresaId: string, dados: AgendaConfigUpdateInput) =>
    put<AgendaConfig>(`/agenda/${empresaId}/config`, dados),

  criarTipoAgenda: (empresaId: string, dados: TipoAtendimentoInput) =>
    post<TipoAtendimento>(`/agenda/${empresaId}/tipos`, dados),

  atualizarTipoAgenda: (
    empresaId: string,
    id: string,
    dados: Partial<TipoAtendimentoInput> & { ativo?: boolean }
  ) => put<TipoAtendimento>(`/agenda/${empresaId}/tipos/${id}`, dados),

  /** Desativa o tipo (não apaga). */
  concluirOnboarding: (empresaId: string, respostas: OnboardingRespostas) =>
    post<{ concluido: boolean; ja_concluido?: boolean; slug_publico?: string | null }>(`/empresas/${empresaId}/onboarding`, respostas),

  trabalharNoFeriado: (empresaId: string, dia: string) =>
    post<{ data: string; nome: string; aberto: boolean }>(`/agenda/${empresaId}/feriados/${dia}/trabalhar`, {}),

  fecharFeriado: (empresaId: string, dia: string) =>
    request<{ data: string; aberto: boolean }>(`/agenda/${empresaId}/feriados/${dia}/trabalhar`, { method: 'DELETE' }),

  desativarTipoAgenda: (empresaId: string, id: string) =>
    request<TipoAtendimento>(`/agenda/${empresaId}/tipos/${id}`, { method: 'DELETE' }),

  /** TV (sem login): pede um código de 4 dígitos; o token volta uma única vez e fica só na TV. */
  tvPareamento: () => post<{ codigo: string; token: string; expira_em: string }>('/tv/pareamento', {}),

  /** O que a TV mostra: aguardando o código ou o painel. 404 = desconectada; 410 = o código venceu. */
  tvSessao: (token: string) => request<SessaoTV>('/tv/sessao', { headers: { 'X-TV-Token': token } }),

  /** Logado: digita o código da TV e ela passa a mostrar esta oficina. */
  parearTV: (empresaId: string, codigo: string) => post<{ id: string }>(`/agenda/${empresaId}/tv/parear`, { codigo }),

  sessoesTV: (empresaId: string) => request<{ sessoes: SessaoTVAberta[] }>(`/agenda/${empresaId}/tv/sessoes`),

  /** Sem `sessaoId`, desconecta todas as TVs da oficina. */
  revogarTV: (empresaId: string, sessaoId?: string) =>
    post<{ sessoes: SessaoTVAberta[] }>(`/agenda/${empresaId}/tv/revogar`, sessaoId ? { sessao_id: sessaoId } : {}),

  /** Chegadas marcadas pelo link público que esta pessoa ainda não viu. */
  novosAgenda: (empresaId: string) => request<NovosAgenda>(`/agenda/${empresaId}/novos`),

  novosAgendaVistos: (empresaId: string) => post<NovosAgenda>(`/agenda/${empresaId}/novos/visto`, {}),

  // Link público (sem login): a API aceita as chamadas sem token.
  oficinaPublica: (slug: string) => request<OficinaPublica>(`/agenda/publico/${encodeURIComponent(slug)}`),

  diasPublico: (slug: string, mes: string, tipoId?: string) =>
    request<Record<string, StatusDiaPublico>>(
      `/agenda/publico/${encodeURIComponent(slug)}/dias?mes=${mes}${tipoId ? `&tipo_id=${tipoId}` : ''}`
    ),

  horariosPublico: (slug: string, data: string, tipoId?: string) =>
    request<string[]>(`/agenda/publico/${encodeURIComponent(slug)}/horarios?data=${data}${tipoId ? `&tipo_id=${tipoId}` : ''}`),

  agendarPublico: (slug: string, dados: AgendarPublicoInput) =>
    post<AgendarPublicoResposta>(`/agenda/publico/${encodeURIComponent(slug)}/agendar`, dados),

  agendaCalendario: (empresaId: string, inicio: string, fim: string) =>
    request<CalendarioResposta>(
      `/agenda/${empresaId}/calendario?inicio=${encodeURIComponent(inicio)}&fim=${encodeURIComponent(fim)}`
    ),

  criarEventoAgenda: (empresaId: string, dados: EventoAgendaCreateInput) =>
    post<EventoAgenda>(`/agenda/${empresaId}/eventos`, dados),

  atualizarEventoAgenda: (empresaId: string, id: string, dados: EventoAgendaUpdateInput) =>
    put<EventoAgenda>(`/agenda/${empresaId}/eventos/${id}`, dados),

  chegouAgenda: (empresaId: string, id: string, dados: ChegouAgendaInput) =>
    post<ChegouAgendaResposta>(`/agenda/${empresaId}/eventos/${id}/chegou`, dados),

  // Registro de Ponto Eletrônico
  // Quem bate o ponto é o usuário logado; data, hora, distância e "dentro do raio" são decididos pelo servidor.
  registrarPonto: (empresaId: string, dados: { tipo: RegistroPonto['tipo']; latitude?: number; longitude?: number }) =>
    post<RegistroPonto>(`/equipe/pontos/${empresaId}`, dados),

  listarPontos: (empresaId: string, dataFiltro?: string) =>
    request<RegistroPonto[]>(
      `/equipe/pontos/${empresaId}${dataFiltro ? `?data=${encodeURIComponent(dataFiltro)}` : ''}`
    ),

  listarMeusPontosHoje: (empresaId: string) =>
    request<RegistroPonto[]>(`/equipe/pontos/${empresaId}/meus-hoje`),

  // Avaliações de Clientes (NPS & 5 Estrelas em 3 categorias). A média do mecânico é atualizada pelo banco (trigger).
  // Rotas públicas (sem login): o token assinado do link aponta para a OS; o servidor deriva todo o resto.
  obterAvaliacaoPublica: (token: string) =>
    request<{
      cliente_nome: string;
      veiculo_modelo: string;
      veiculo_placa: string;
      mecanico_nome?: string | null;
      ja_avaliada: boolean;
      expirada?: boolean;
      expira_em?: string | null;
    }>(`/equipe/avaliar/${encodeURIComponent(token)}`),
  salvarAvaliacaoOS: (dados: {
    token: string;
    nota_servico: number;
    nota_atendimento: number;
    nota_prazo: number;
    comentario: string | null;
  }) => post<AvaliacaoOS>('/equipe/avaliar', dados),
  // Link para o atendente/mecânico mandar ao cliente (só OS finalizada ou paga). `caminho` é relativo à origem do app.
  gerarLinkAvaliacao: (empresaId: string, osId: string) =>
    request<{ token: string; caminho: string; expira_em?: string | null }>(`/equipe/avaliacoes/${empresaId}/link/${osId}`),
  enviarAvaliacaoOS: (
    empresaId: string,
    osId: string,
    dados: { canal: 'WHATSAPP' | 'EMAIL'; email_destino?: string | null }
  ) =>
    post<{ sucesso: boolean; canal: string; caminho: string; expira_em: string; mensagem: string }>(
      `/equipe/avaliacoes/${empresaId}/enviar/${osId}`,
      dados
    ),

  listarAvaliacoesOS: (empresaId: string) =>
    request<AvaliacaoOS[]>(`/equipe/avaliacoes/${empresaId}`),

  // Prévia e Lançamento da Folha no Contas a Pagar
  obterPreviaFolha: (empresaId: string, mesReferencia: string) =>
    request<FolhaPrevia>(
      `/equipe/folha/${empresaId}/previa?mes_referencia=${encodeURIComponent(mesReferencia)}`
    ),

  lancarFolhaContasAPagar: (
    empresaId: string,
    dados: {
      mes_referencia: string;
      data_vencimento?: string;
      incluir_vales?: boolean;
      descricao_custom?: string;
    }
  ) =>
    post<{
      sucesso: boolean;
      total_funcionarios: number;
      valor_total_folha: number;
      transacao_id: string;
      mensagem: string;
    }>(`/equipe/folha/${empresaId}/lancar-contas-a-pagar`, dados),

  // Configurações da Oficina (empresa + configuracoes_empresa)
  getFormasPagamento: () => request<string[]>('/formas-pagamento/'),

  obterChavePix: (empresaId: string) =>
    request<Record<string, any>>(`/empresas/${empresaId}/configuracoes`).then(
      (cfg) => String(cfg.chave_pix || '')
    ),

  obterRaioPonto: (empresaId: string) =>
    request<Record<string, any>>(`/empresas/${empresaId}/configuracoes`).then((cfg) => ({
      raioMetros: Number(cfg.raio_gps_metros || 100),
      gpsConfigurado: cfg.latitude_gps != null && cfg.longitude_gps != null,
    })),

  listarLogsAuditoria: (
    empresaId: string,
    params?: {
      tabela?: string;
      operacao?: string;
      dataIni?: string;
      dataFim?: string;
      limit?: number;
    }
  ) => {
    const q = new URLSearchParams();
    if (params?.tabela) q.set('tabela', params.tabela);
    if (params?.operacao) q.set('operacao', params.operacao);
    if (params?.dataIni) q.set('data_ini', params.dataIni);
    if (params?.dataFim) q.set('data_fim', params.dataFim);
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return request<LogAuditoria[]>(`/logs/${empresaId}${qs ? `?${qs}` : ''}`);
  },

  exportarLogsAuditoriaTexto: async (
    empresaId: string,
    params?: { dataIni?: string; dataFim?: string }
  ): Promise<string> => {
    const q = new URLSearchParams();
    if (params?.dataIni) q.set('data_ini', params.dataIni);
    if (params?.dataFim) q.set('data_fim', params.dataFim);
    const qs = q.toString();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const headers = new Headers();
    if (session?.access_token) headers.set('Authorization', `Bearer ${session.access_token}`);
    const response = await fetch(`${API_BASE_URL}/logs/${empresaId}/exportar${qs ? `?${qs}` : ''}`, {
      headers,
    });
    if (!response.ok) {
      throw new ApiError('Não foi possível exportar o relatório de auditoria.', response.status);
    }
    return response.text();
  },

  obterConfiguracoesOficina: async (empresaId: string): Promise<ConfiguracoesOficina> => {
    const [empresas, cfg] = await Promise.all([
      request<Empresa[]>(`/empresas/?empresa_id=${empresaId}`),
      request<Record<string, any>>(`/empresas/${empresaId}/configuracoes`),
    ]);
    const emp: Record<string, any> = empresas.find((e) => e.id === empresaId) || {};
    return {
      empresa_id: empresaId,
      nome_fantasia: emp.nome_fantasia || 'Mecanify Oficina',
      razao_social: emp.razao_social || '',
      cnpj: emp.cnpj || '',
      inscricao_estadual: cfg.inscricao_estadual || '',
      telefone: emp.telefone || '',
      whatsapp: cfg.whatsapp || emp.telefone || '',
      email: emp.email || '',
      endereco: emp.endereco || '',
      observacoes_os: emp.observacoes_os || '',
      chave_pix: cfg.chave_pix || '',
      cor_primaria: cfg.cor_primaria || COR_PRIMARIA_PADRAO,
      cor_secundaria: cfg.cor_secundaria || COR_SECUNDARIA_PADRAO,
      logo_b64: cfg.logo_b64 || null,
      latitude_gps: cfg.latitude_gps ?? null,
      longitude_gps: cfg.longitude_gps ?? null,
      raio_gps_metros: cfg.raio_gps_metros || 100,
      margem_padrao_pct: cfg.margem_padrao_pct ?? null,
      taxa_debito_pct: cfg.taxa_debito_pct ?? null,
      taxas_credito_pct: cfg.taxas_credito_pct || {},
      parcelas_sem_juros: cfg.parcelas_sem_juros ?? 12,
    };
  },

  salvarConfiguracoesOficina: async (
    empresaId: string,
    dados: Partial<ConfiguracoesOficina>
  ): Promise<void> => {
    const texto = (v?: string | null) => (v && v.trim() ? v.trim() : null);
    await put(`/empresas/${empresaId}`, {
      ...(texto(dados.nome_fantasia) ? { nome_fantasia: texto(dados.nome_fantasia) } : {}),
      razao_social: texto(dados.razao_social),
      cnpj: texto(dados.cnpj),
      telefone: texto(dados.telefone),
      endereco: texto(dados.endereco),
      observacoes_os: texto(dados.observacoes_os),
      // e-mail vazio é recusado pelo backend (EmailStr): só envia quando preenchido
      ...(texto(dados.email) ? { email: texto(dados.email) } : {}),
    });
    await put(`/empresas/${empresaId}/configuracoes`, {
      nome_exibicao: texto(dados.nome_fantasia),
      cor_primaria: dados.cor_primaria,
      cor_secundaria: dados.cor_secundaria,
      logo_b64: dados.logo_b64,
      inscricao_estadual: texto(dados.inscricao_estadual),
      whatsapp: texto(dados.whatsapp),
      chave_pix: texto(dados.chave_pix),
      latitude_gps: dados.latitude_gps ?? null,
      longitude_gps: dados.longitude_gps ?? null,
      raio_gps_metros: dados.raio_gps_metros ?? 100,
      ...(dados.margem_padrao_pct !== undefined ? { margem_padrao_pct: dados.margem_padrao_pct } : {}),
      ...(dados.taxa_debito_pct !== undefined ? { taxa_debito_pct: dados.taxa_debito_pct } : {}),
      ...(dados.taxas_credito_pct !== undefined ? { taxas_credito_pct: dados.taxas_credito_pct } : {}),
      ...(dados.parcelas_sem_juros !== undefined ? { parcelas_sem_juros: dados.parcelas_sem_juros } : {}),
    });
  },

  geocodificarEndereco: async (
    busca: string
  ): Promise<{
    latitude: number | null;
    longitude: number | null;
    endereco_formatado?: string;
    logradouro?: string;
    bairro?: string;
    cidade?: string;
    estado?: string;
    cep?: string;
  }> => {
    const limpo = busca.trim();
    const cepMatch = limpo.match(/\b\d{5}-?\d{3}\b/);
    const digitos = cepMatch ? cepMatch[0].replace(/\D/g, '') : limpo.replace(/\D/g, '');

    if (digitos.length === 8) {
      type GeoParcial = {
        latitude: number | null;
        longitude: number | null;
        endereco_formatado?: string;
        logradouro?: string;
        bairro?: string;
        cidade?: string;
        estado?: string;
        cep?: string;
      };
      let parcial: GeoParcial | null = null;

      // 1. AwesomeAPI (CORS aberto, geralmente inclui lat/lng + logradouro/cidade)
      try {
        const res = await fetch(`https://cep.awesomeapi.com.br/json/${digitos}`);
        if (res.ok) {
          const data = await res.json();
          if (data.city || data.address || (data.lat && data.lng)) {
            parcial = {
              latitude: data.lat ? parseFloat(data.lat) : null,
              longitude: data.lng ? parseFloat(data.lng) : null,
              endereco_formatado: `${data.address || ''}, ${data.district || ''} — ${data.city || ''}/${data.state || ''} — CEP ${data.cep || ''}`,
              logradouro: data.address,
              bairro: data.district,
              cidade: data.city,
              estado: data.state,
              cep: data.cep,
            };
            if (parcial.latitude != null && parcial.longitude != null) {
              return parcial;
            }
          }
        }
      } catch {}

      // 2. BrasilAPI v2 (completa coordenadas ou endereço quando AwesomeAPI não traz tudo)
      try {
        const res = await fetch(`https://brasilapi.com.br/api/cep/v2/${digitos}`);
        if (res.ok) {
          const cepData = await res.json();
          const coords = cepData.location?.coordinates;
          if (cepData.city || cepData.street || (coords?.latitude && coords?.longitude)) {
            const br: GeoParcial = {
              latitude: coords?.latitude ? parseFloat(coords.latitude) : parcial?.latitude ?? null,
              longitude: coords?.longitude ? parseFloat(coords.longitude) : parcial?.longitude ?? null,
              endereco_formatado: `${cepData.street || parcial?.logradouro || ''}, ${cepData.neighborhood || parcial?.bairro || ''} — ${cepData.city || parcial?.cidade || ''}/${cepData.state || parcial?.estado || ''} — CEP ${cepData.cep || parcial?.cep || digitos}`,
              logradouro: cepData.street || parcial?.logradouro,
              bairro: cepData.neighborhood || parcial?.bairro,
              cidade: cepData.city || parcial?.cidade,
              estado: cepData.state || parcial?.estado,
              cep: cepData.cep || parcial?.cep,
            };
            if (br.latitude != null && br.longitude != null) {
              return br;
            }
            parcial = parcial || br;
          }
        }
      } catch {}

      // 3. ViaCEP como fallback confiável para endereço (mesmo sem GPS)
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digitos}/json/`);
        if (res.ok) {
          const data = await res.json();
          if (!data.erro && (data.logradouro || data.localidade)) {
            return {
              latitude: parcial?.latitude ?? null,
              longitude: parcial?.longitude ?? null,
              endereco_formatado: `${data.logradouro || ''}, ${data.bairro || ''} — ${data.localidade || ''}/${data.uf || ''} — CEP ${data.cep || digitos}`,
              logradouro: data.logradouro || parcial?.logradouro,
              bairro: data.bairro || parcial?.bairro,
              cidade: data.localidade || parcial?.cidade,
              estado: data.uf || parcial?.estado,
              cep: data.cep || parcial?.cep,
            };
          }
        }
      } catch {}

      if (parcial) return parcial;
    }

    throw new Error('Não foi possível encontrar o endereço ou as coordenadas para o CEP informado.');
  },

  obterPlanos: async (): Promise<PlanoCatalogo[]> => {
    return request<PlanoCatalogo[]>('/planos');
  },

  obterAssinatura: async (empresaId: string): Promise<AssinaturaDetalhadaResponse> => {
    return request<AssinaturaDetalhadaResponse>(`/assinaturas/${empresaId}`);
  },

  iniciarCheckoutAssinatura: async (
    empresaId: string,
    payload: { plano_slug: string; ciclo: CicloAssinatura; forma_pagamento: FormaCheckoutAssinatura }
  ): Promise<{ checkout_url?: string | null; client_secret?: string | null; payment_id?: string | null; subscription_id?: string | null }> => {
    return post(`/assinaturas/${empresaId}/checkout`, payload);
  },

  confirmarSessaoCheckout: async (
    empresaId: string,
    sessionId: string
  ): Promise<ConfirmarSessaoCheckoutResponse> => {
    return post(`/assinaturas/${empresaId}/confirmar-sessao`, { session_id: sessionId });
  },

  confirmarPagamentoCheckout: async (
    empresaId: string,
    payload: { payment_id: string; confirmation_token: string }
  ): Promise<ConfirmarSessaoCheckoutResponse> => {
    return post(`/assinaturas/${empresaId}/confirmar-pagamento`, payload);
  },

  trocarPlanoAssinatura: async (
    empresaId: string,
    payload: { plano_slug: string; ciclo: CicloAssinatura }
  ): Promise<{ tipo_troca: string; mensagem: string; detalhes: AssinaturaDetalhadaResponse }> => {
    return post(`/assinaturas/${empresaId}/trocar-plano`, payload);
  },

  cancelarAssinatura: async (
    empresaId: string,
    payload: CancelarAssinaturaPayload
  ): Promise<{ alerta_enviado: boolean; detalhes: AssinaturaDetalhadaResponse }> => {
    return post(`/assinaturas/${empresaId}/cancelar`, payload);
  },

  adminListarAssinaturas: async (): Promise<{
    itens: AssinaturaAdminItem[];
    planos: PlanoCatalogo[];
  }> => {
    return request('/admin/assinaturas');
  },

  adminAtualizarAssinatura: async (
    empresaId: string,
    payload: {
      plano_slug?: string;
      ciclo?: CicloAssinatura;
      status?: string;
      dias_cortesia?: number;
      limites_override?: Record<string, unknown>;
    }
  ): Promise<AssinaturaDetalhadaResponse> => {
    return request(`/admin/assinaturas/${empresaId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  adminGerarLinkCobranca: async (
    empresaId: string,
    payload: { valor: number; descricao: string; forma_pagamento: FormaCheckoutAssinatura }
  ): Promise<{ checkout_url?: string | null; client_secret?: string | null; payment_id: string }> => {
    return post(`/admin/assinaturas/${empresaId}/link-cobranca`, payload);
  },

  // ------------------------------------------------------------------ Histórico OS, Kardex XML & Módulo Fiscal
  listarEventosOS: (empresaId: string, osId: string): Promise<OSHistoricoItem[]> =>
    request<OSHistoricoItem[]>(`/os/${empresaId}/${osId}/historico`),

  previewXmlEstoque: (empresaId: string, arquivo: File): Promise<XmlPreviewResponse> => {
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    return request<XmlPreviewResponse>(`/estoque/${empresaId}/xml/preview`, { method: 'POST', body: fd });
  },

  importarXmlEstoque: (
    empresaId: string,
    payload: {
      chave_acesso: string;
      numero: string;
      serie: string;
      fornecedor_cnpj: string;
      fornecedor_nome: string;
      data_emissao: string;
      valor_total: number;
      xml_conteudo?: string;
      itens: XmlPreviewItem[];
    }
  ): Promise<{ sucesso: boolean; nota_entrada_id: string; itens_processados: number }> =>
    post(`/estoque/${empresaId}/xml/importar`, payload),

  importarXmlNaOS: (
    empresaId: string,
    osId: string,
    payload: {
      chave_acesso: string;
      numero: string;
      serie: string;
      fornecedor_cnpj: string;
      fornecedor_nome: string;
      data_emissao: string;
      valor_total: number;
      xml_conteudo?: string;
      itens: XmlPreviewItem[];
    }
  ): Promise<{ sucesso: boolean; nota_entrada_id: string; itens_processados: number; itens_os: OSItem[] }> =>
    post(`/os/${empresaId}/${osId}/xml/importar`, payload),

  listarKardexItem: (empresaId: string, itemId: string): Promise<EstoqueMovimentacao[]> =>
    request<EstoqueMovimentacao[]>(`/estoque/${empresaId}/${itemId}/kardex`),

  obterConfigFiscal: (empresaId: string): Promise<FiscalConfig> =>
    request<FiscalConfig>(`/fiscal-config/${empresaId}`),

  atualizarConfigFiscal: (empresaId: string, payload: FiscalConfigUpdateInput): Promise<FiscalConfig> =>
    put<FiscalConfig>(`/fiscal-config/${empresaId}`, payload),

  enviarCertificadoA1: (
    empresaId: string,
    arquivo: File,
    senha: string
  ): Promise<{ sucesso: boolean; titular: string; validade?: string | null; mensagem: string }> => {
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    fd.append('senha', senha);
    return request(`/fiscal-config/${empresaId}/certificado`, { method: 'POST', body: fd });
  },

  gerarLinkContador: (empresaId: string): Promise<{ token: string; caminho: string; url: string }> =>
    post(`/fiscal-config/${empresaId}/link-contador`, {}),

  gerarConviteEquipe: (
    empresaId: string,
    dados: { nome: string; email?: string | null; telefone?: string | null; cargo: string }
  ) => post<{ url: string; expira_em: string }>(`/usuarios/${empresaId}/convites`, dados),

  obterConviteEquipe: (token: string) =>
    request<ConviteEquipeInfo>(`/usuarios/convites/${encodeURIComponent(token)}`),

  aceitarConviteEquipe: (token: string, dados: { nome: string; email: string; senha: string }) =>
    post<{ email: string }>(`/usuarios/convites/${encodeURIComponent(token)}/aceitar`, dados),

  obterContadorPublico: (token: string): Promise<FiscalConfig> =>
    request<FiscalConfig>(`/fiscal-config/contador/${encodeURIComponent(token)}`),

  salvarContadorPublico: (
    token: string,
    payload: FiscalConfigUpdateInput & { certificado_pfx_base64?: string | null; certificado_senha?: string | null }
  ): Promise<{ sucesso: boolean; config: FiscalConfig; mensagem: string }> =>
    post(`/fiscal-config/contador/${encodeURIComponent(token)}`, payload),

  listarNotasFiscais: (
    empresaId: string,
    p: { tipo?: string; status?: string; mes?: string; busca?: string; skip?: number; limit?: number } = {}
  ): Promise<NotasFiscaisListResponse> => {
    const q = new URLSearchParams();
    if (p.tipo) q.set('tipo', p.tipo);
    if (p.status) q.set('status', p.status);
    if (p.mes) q.set('mes', p.mes);
    if (p.busca?.trim()) q.set('busca', p.busca.trim());
    q.set('skip', String(p.skip ?? 0));
    q.set('limit', String(p.limit ?? 30));
    return request<NotasFiscaisListResponse>(`/notas-fiscais/${empresaId}?${q.toString()}`);
  },

  precheckEmissaoOS: (empresaId: string, osId: string): Promise<PrecheckEmissaoOS> =>
    request<PrecheckEmissaoOS>(`/notas-fiscais/${empresaId}/os/${osId}`),

  emitirNotasOS: (
    empresaId: string,
    osId: string,
    payload: { emitir_nfe: boolean; emitir_nfse: boolean; confirmar_sem_lastro: boolean }
  ): Promise<{ sucesso: boolean; notas: NotaFiscalItem[] }> =>
    post(`/notas-fiscais/${empresaId}/emitir-os/${osId}`, payload),

  cancelarNotaFiscal: (empresaId: string, notaId: string, motivo: string): Promise<NotaFiscalItem> =>
    post(`/notas-fiscais/${empresaId}/${notaId}/cancelar`, { motivo }),

  sincronizarNotaFiscal: (empresaId: string, notaId: string): Promise<NotaFiscalItem> =>
    post(`/notas-fiscais/${empresaId}/${notaId}/sincronizar`, {}),

  baixarNotaFiscalBlob: (empresaId: string, notaId: string, formato: 'pdf' | 'xml'): Promise<Blob> =>
    requestBlob(`/notas-fiscais/${empresaId}/${notaId}/${formato}`),

  exportarZipNotas: (empresaId: string, mes: string): Promise<Blob> =>
    requestBlob(`/notas-fiscais/${empresaId}/exportar-zip?mes=${encodeURIComponent(mes)}`),

  buscarViaCep: async (cep: string): Promise<{
    cep: string;
    logradouro: string;
    bairro: string;
    localidade: string;
    uf: string;
    ibge: string;
  }> => {
    const limpo = cep.replace(/\D/g, '');
    if (limpo.length !== 8) throw new Error('Informe um CEP com 8 dígitos.');
    const r = await fetch(`https://viacep.com.br/ws/${limpo}/json/`);
    if (!r.ok) throw new Error('Não foi possível consultar o CEP agora.');
    const d = await r.json();
    if (d.erro) throw new Error('CEP não encontrado.');
    return d;
  },
};

const RAIO_GPS_PADRAO = 100;

const PARAMETROS_FOLHA_PADRAO: ParametrosFolha = {
  dia_pagamento: 5,
  dia_adiantamento: 20,
  comissao_global_servico_pct: 15,
  comissao_global_peca_pct: 5,
  paga_hora_extra_padrao: true,
  valor_hora_extra_padrao: 25,
};

/**
 * Versões antigas guardavam WhatsApp, chave PIX, GPS do ponto e parâmetros da folha só no navegador do dono.
 * Leva esses valores para o servidor uma única vez (só preenche o que o servidor ainda não tem) e apaga a cópia local.
 * Se falhar, mantém a cópia e tenta no próximo login.
 */
export async function migrarConfigLocal(empresaId: string): Promise<void> {
  const chaveCustom = `autotec_oficina_custom_${empresaId}`;
  const chaveFolha = `autotec_parametros_folha_${empresaId}`;
  const ler = (k: string): Record<string, any> | null => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const custom = ler(chaveCustom);
  const folha = ler(chaveFolha);
  if (!custom && !folha) return;

  const cfg = await request<Record<string, any>>(`/empresas/${empresaId}/configuracoes`);
  const vazio = (v: unknown) => v === null || v === undefined || v === '';
  const corpo: Record<string, unknown> = {};

  for (const campo of ['whatsapp', 'chave_pix', 'inscricao_estadual', 'latitude_gps', 'longitude_gps']) {
    if (vazio(cfg[campo]) && !vazio(custom?.[campo])) corpo[campo] = custom![campo];
  }
  // O servidor sempre devolve um raio (padrão 100 m): só vale o valor antigo se o do servidor ainda for o padrão.
  if ((vazio(cfg.raio_gps_metros) || cfg.raio_gps_metros === RAIO_GPS_PADRAO) && !vazio(custom?.raio_gps_metros)) {
    corpo.raio_gps_metros = custom!.raio_gps_metros;
  }
  // Parâmetros da folha: o servidor sempre tem um valor; só troca se ainda for o padrão.
  const mapaFolha: Array<[keyof ParametrosFolha, string]> = [
    ['dia_pagamento', 'dia_pagamento_folha'],
    ['dia_adiantamento', 'dia_adiantamento_folha'],
    ['comissao_global_servico_pct', 'comissao_global_servico_pct'],
    ['comissao_global_peca_pct', 'comissao_global_peca_pct'],
    ['paga_hora_extra_padrao', 'paga_hora_extra_padrao'],
    ['valor_hora_extra_padrao', 'valor_hora_extra_padrao'],
  ];
  for (const [local, servidor] of mapaFolha) {
    const noServidor = cfg[servidor];
    if ((vazio(noServidor) || noServidor === PARAMETROS_FOLHA_PADRAO[local]) && !vazio(folha?.[local])) {
      corpo[servidor] = folha![local];
    }
  }

  if (Object.keys(corpo).length > 0) {
    await put(`/empresas/${empresaId}/configuracoes`, corpo);
  }
  localStorage.removeItem(chaveCustom);
  localStorage.removeItem(chaveFolha);
}

// Cores de marca padrão da oficina (dado de configuração, não estilo de tela).
export const COR_PRIMARIA_PADRAO = '#1e3a8a';
export const COR_SECUNDARIA_PADRAO = '#38BDF8';
