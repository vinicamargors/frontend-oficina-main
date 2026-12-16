export type CargoUsuario = 'master' | 'DONO' | 'MECANICO' | 'ATENDENTE' | 'FINANCEIRO';

export type StatusOS =
  | 'ORCAMENTO'
  | 'AGUARDANDO_PECA'
  | 'EXECUCAO'
  | 'FINALIZADO'
  | 'PAGO'
  | 'ORCAMENTO_RECUSADO';

export type TipoItemOS = 'PECA' | 'MAO_OBRA' | 'TERCEIRIZADO';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  telefone?: string | null;
  cargo: CargoUsuario;
  ativo: boolean;
  bate_ponto?: boolean | null;
  empresa_id?: string | null;
  /** Da empresa: oficina recém-cadastrada que ainda não respondeu o onboarding. */
  onboarding_pendente?: boolean;
  salario_base?: number | null;
  comissao_servico_pct?: number | null;
  comissao_peca_pct?: number | null;
  vale_transporte?: number | null;
  vale_refeicao?: number | null;
  paga_hora_extra?: boolean | null;
  valor_hora_extra?: number | null;
  estrelas_media?: number | null;
  total_avaliacoes?: number | null;
}

export interface Empresa {
  id: string;
  nome_fantasia: string;
  razao_social?: string | null;
  cnpj?: string | null;
  email?: string | null;
  telefone?: string | null;
  endereco?: string | null;
  observacoes_os?: string | null;
  ativo: boolean;
  plano: string;
}

export interface Cliente {
  id: string;
  nome: string;
  telefone: string;
  email?: string | null;
  cpf_cnpj?: string | null;
  endereco?: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero_endereco?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade_ibge?: string | null;
  uf?: string | null;
  indicador_ie?: number | null;
  inscricao_estadual?: string | null;
  empresa_id: string;
}

export interface ClienteCreateInput {
  nome: string;
  telefone: string;
  email?: string | null;
  cpf_cnpj?: string | null;
  endereco?: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero_endereco?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade_ibge?: string | null;
  uf?: string | null;
  indicador_ie?: number | null;
  inscricao_estadual?: string | null;
  empresa_id: string;
}

export interface ClienteUpdateInput {
  nome?: string;
  telefone?: string;
  email?: string | null;
  cpf_cnpj?: string | null;
  endereco?: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero_endereco?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade_ibge?: string | null;
  uf?: string | null;
  indicador_ie?: number | null;
  inscricao_estadual?: string | null;
}

export interface Veiculo {
  id: string;
  placa: string;
  modelo: string;
  marca?: string | null;
  cor?: string | null;
  km_atual?: number | null;
  ano?: number | null;
  chassi?: string | null;
  cliente_id: string;
  empresa_id: string;
  clientes?: {
    nome: string;
    telefone: string;
  } | null;
}

export interface VeiculoCreateInput {
  placa: string;
  modelo: string;
  marca?: string | null;
  cor?: string | null;
  km_atual?: number | null;
  ano?: number | null;
  chassi?: string | null;
  cliente_id: string;
  empresa_id: string;
}

export interface VeiculoUpdateInput {
  placa?: string;
  modelo?: string;
  marca?: string | null;
  cor?: string | null;
  km_atual?: number | null;
  ano?: number | null;
  chassi?: string | null;
  cliente_id?: string;
}

export interface ConsultaPlacaResponse {
  marca: string;
  modelo: string;
  cor: string;
  ano: string | number;
  chassi: string;
}

export interface EstoqueItem {
  id: string;
  nome: string;
  categoria: string;
  quantidade: number;
  custo: number;
  venda: number;
  minimo_alerta: number;
  codigo?: string | null;
  ncm?: string | null;
  cest?: string | null;
  cfop_padrao?: string | null;
  csosn_cst?: string | null;
  origem?: number | null;
  unidade?: string | null;
  ean?: string | null;
  ultima_nota_entrada_id?: string | null;
  empresa_id: string;
}

export interface EstoqueCreateInput {
  nome: string;
  categoria: string;
  quantidade: number;
  custo: number;
  venda: number;
  minimo_alerta: number;
  codigo?: string | null;
  ncm?: string | null;
  cest?: string | null;
  cfop_padrao?: string | null;
  csosn_cst?: string | null;
  origem?: number | null;
  unidade?: string | null;
  ean?: string | null;
  empresa_id: string;
}

export interface EstoqueUpdateInput {
  nome?: string;
  categoria?: string;
  quantidade?: number;
  custo?: number;
  venda?: number;
  minimo_alerta?: number;
  codigo?: string | null;
  ncm?: string | null;
  cest?: string | null;
  cfop_padrao?: string | null;
  csosn_cst?: string | null;
  origem?: number | null;
  unidade?: string | null;
  ean?: string | null;
}

export interface EstoqueListResponse {
  itens: EstoqueItem[];
  stats: {
    total_itens: number;
    estoque_baixo: number;
    valor_total_custo: number;
    valor_total_venda: number;
  };
}

export interface ItemCritico {
  id: string;
  nome: string;
  quantidade: number;
  minimo_alerta: number;
  categoria: string;
}

export interface UltimaOS {
  id: string;
  numero?: number;
  cliente_id?: string;
  veiculo_id?: string;
  km_atual?: number | null;
  status: StatusOS;
  data_abertura: string;
  /** Quando a OS entrou na etapa (status) atual; o Radar conta "parada há X" daqui. */
  etapa_alterada_em?: string | null;
  mecanico_responsavel_id?: string | null;
  total_geral: number;
  descricao_problema?: string | null;
  clientes?: {
    nome?: string;
    telefone?: string;
  } | null;
  veiculos?: {
    placa?: string;
    modelo?: string;
  } | null;
}

export interface Paginado<T> {
  items: T[];
  total: number;
  skip: number;
  limit: number;
}

export type EstoqueResumo = EstoqueListResponse['stats'];

export interface OSPaginatedResponse {
  items: UltimaOS[];
  total: number;
  skip: number;
  limit: number;
}

export interface OSCreateInput {
  cliente_id: string;
  veiculo_id: string;
  mecanico_responsavel_id?: string | null;
  descricao_problema?: string;
  km_atual?: number | null;
  empresa_id: string;
}

export interface OSUpdateInput {
  mecanico_responsavel_id?: string | null;
  descricao_problema?: string | null;
  km_atual?: number | null;
  status?: StatusOS;
  forma_pagamento?: string | null;
  parcelas?: number | null;
}

export interface OSItem {
  id: string;
  os_id: string;
  estoque_id?: string | null;
  tipo: TipoItemOS;
  nome_item: string;
  quantidade: number;
  custo_unitario?: number | null;
  venda_unitario: number;
}

export interface OSItemCreateInput {
  estoque_id?: string | null;
  tipo: TipoItemOS;
  nome_item: string;
  quantidade: number;
  custo_unitario?: number | null;
  venda_unitario: number;
}

export interface OSItemUpdateInput {
  tipo?: TipoItemOS;
  nome_item?: string;
  quantidade?: number;
  custo_unitario?: number | null;
  venda_unitario?: number;
}

export interface OSDossie {
  ordem: {
    id: string;
    numero?: number;
    cliente_id: string;
    veiculo_id: string;
    mecanico_responsavel_id?: string | null;
    status: StatusOS;
    total_pecas: number;
    total_mao_obra: number;
    total_geral: number;
    lucro_estimado?: number;
    forma_pagamento?: string | null;
    data_abertura: string;
    data_fechamento?: string | null;
    descricao_problema?: string | null;
    km_atual?: number | null;
    clientes?: {
      nome?: string;
      telefone?: string;
      email?: string | null;
      cpf_cnpj?: string;
      endereco?: string;
      cep?: string | null;
      logradouro?: string | null;
      numero_endereco?: string | null;
      complemento?: string | null;
      bairro?: string | null;
      cidade_ibge?: string | null;
      uf?: string | null;
    } | null;
    veiculos?: {
      placa?: string;
      modelo?: string;
      marca?: string;
      cor?: string;
      ano?: number;
      chassi?: string;
      km_atual?: number;
    } | null;
    usuarios?: {
      nome?: string;
    } | null;
  };
  itens: OSItem[];
  empresa: {
    nome_fantasia?: string;
    razao_social?: string;
    cnpj?: string;
    telefone?: string;
    email?: string;
    endereco?: string;
    observacoes_os?: string;
  };
}

/** OS abertas de um mecânico; `usuario_id` null é o grupo "Sem mecânico". */
export interface CargaMecanico {
  usuario_id: string | null;
  nome: string;
  total: number;
  por_status: Record<string, number>;
  de_folga_hoje: boolean;
}

export interface LotacaoPatio {
  no_patio: number;
  agendados_hoje: number;
  chegaram_hoje: number;
  vagas_ocupadas_agora: number;
  vagas_total: number;
}

export interface DashboardOperacional {
  carga_por_mecanico?: CargaMecanico[];
  lotacao?: LotacaoPatio;
  total_abertas: number;
  estoque_critico_count: number;
  status_counts: Record<StatusOS | string, number>;
  ultimas_os: UltimaOS[];
  itens_criticos: ItemCritico[];
}

export type TipoTransacao = 'DESPESA' | 'RECEITA';
export type StatusTransacao = 'PENDENTE' | 'LIQUIDADO' | 'ATRASADO' | 'CANCELADO';

export interface TransacaoFinanceira {
  id: string;
  empresa_id: string;
  tipo: TipoTransacao;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  data_liquidacao?: string | null;
  status: StatusTransacao;
  forma_pagamento?: string | null;
  observacoes?: string | null;
  created_at?: string;
}

export interface TransacaoCreateInput {
  tipo: TipoTransacao;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  data_liquidacao?: string | null;
  status?: StatusTransacao;
  forma_pagamento?: string | null;
  observacoes?: string | null;
  empresa_id: string;
}

export interface TransacaoUpdateInput {
  tipo?: TipoTransacao;
  descricao?: string;
  categoria?: string;
  valor?: number;
  data_vencimento?: string;
  data_liquidacao?: string | null;
  status?: StatusTransacao;
  forma_pagamento?: string | null;
  observacoes?: string | null;
}

export interface TransacoesListResponse {
  transacoes: TransacaoFinanceira[];
  resumo: {
    total_despesas_pagas: number;
    total_despesas_pendentes: number;
    total_receitas_recebidas: number;
    total_receitas_pendentes: number;
    saldo_liquido_periodo: number;
  };
}

export interface SerieTemporalMes {
  mes_ano: string;
  faturamento: number;
  lucro: number;
}

export interface FinanceiroResponse {
  faturamento_pago: number;
  faturamento_projetado: number;
  lucro_realizado: number;
  custo_informado: number;
  vendas_sem_custo: number;
  ticket_medio: number;
  historico_6_meses: SerieTemporalMes[];
}

export interface RankingCliente {
  nome: string;
  lucro: number;
  faturamento: number;
  qtd_os: number;
}

export interface ProdutividadeMecanico {
  nome: string;
  lucro_gerado: number;
  faturamento_gerado: number;
  qtd_os: number;
}

export interface MetodoPagamento {
  forma: string;
  qtd: number;
  valor_total: number;
}

export interface RentabilidadeMarca {
  marca: string;
  lucro: number;
  faturamento: number;
  qtd_os: number;
}

export interface InteligenciaFinanceiraResponse {
  top_10_clientes: RankingCliente[];
  piores_10_clientes: RankingCliente[];
  produtividade_mecanicos: ProdutividadeMecanico[];
  metodos_pagamento: MetodoPagamento[];
  rentabilidade_marcas: RentabilidadeMarca[];
  origem_faturamento: Record<string, number>;
  lead_time_medio_horas: number;
  taxa_conversao_orcamentos: number;
}

export interface UsuarioCreateInput {
  nome: string;
  email: string;
  telefone?: string | null;
  cargo: CargoUsuario;
  senha?: string;
  salario_base?: number | null;
  comissao_servico_pct?: number | null;
  comissao_peca_pct?: number | null;
  vale_transporte?: number | null;
  vale_refeicao?: number | null;
  paga_hora_extra?: boolean | null;
  valor_hora_extra?: number | null;
  bate_ponto?: boolean | null;
  empresa_id: string;
}

export interface UsuarioUpdateInput {
  nome?: string;
  email?: string;
  telefone?: string | null;
  cargo?: CargoUsuario;
  ativo?: boolean;
  bate_ponto?: boolean | null;
  senha?: string;
  salario_base?: number | null;
  comissao_servico_pct?: number | null;
  comissao_peca_pct?: number | null;
  vale_transporte?: number | null;
  vale_refeicao?: number | null;
  paga_hora_extra?: boolean | null;
  valor_hora_extra?: number | null;
}

export interface EscalaFolga {
  id: string;
  empresa_id: string;
  usuario_id: string;
  tipo: 'FERIAS' | 'FOLGA' | 'ATESTADO' | 'PLANTAO';
  data_inicio: string;
  data_fim: string;
  observacoes?: string | null;
  usuario_nome?: string;
}

export interface RegistroPonto {
  id: string;
  empresa_id: string;
  usuario_id: string;
  usuario_nome?: string;
  data: string;
  hora: string;
  tipo: 'ENTRADA' | 'ALMOCO_SAIDA' | 'ALMOCO_RETORNO' | 'SAIDA';
  latitude?: number | null;
  longitude?: number | null;
  dentro_raio: boolean;
  distancia_metros?: number | null;
}

export interface AvaliacaoOS {
  id: string;
  empresa_id: string;
  os_id: string;
  mecanico_id?: string | null;
  mecanico_nome?: string | null;
  cliente_nome: string;
  veiculo_modelo: string;
  veiculo_placa: string;
  nota: number; // 1 a 5 (média das 3 categorias)
  nota_servico?: number | null;
  nota_atendimento?: number | null;
  nota_prazo?: number | null;
  comentario?: string | null;
  data: string;
}

export interface ParametrosFolha {
  dia_pagamento: number;
  dia_adiantamento: number;
  comissao_global_servico_pct: number;
  comissao_global_peca_pct: number;
  paga_hora_extra_padrao: boolean;
  valor_hora_extra_padrao: number;
}

export interface ConfiguracoesOficina {
  empresa_id: string;
  nome_fantasia: string;
  razao_social?: string | null;
  cnpj?: string | null;
  inscricao_estadual?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  endereco?: string | null;
  observacoes_os?: string | null;
  chave_pix?: string | null;
  cor_primaria?: string | null;
  cor_secundaria?: string | null;
  logo_b64?: string | null;
  latitude_gps?: number | null;
  longitude_gps?: number | null;
  raio_gps_metros?: number | null;
  margem_padrao_pct?: number | null;
  taxa_debito_pct?: number | null;
  /** % da maquininha por nº de parcelas no crédito: {"1": 3.19, ..., "12": 12.9} */
  taxas_credito_pct?: Record<string, number>;
  /** Até quantas parcelas sem juros (oficina paga a taxa); acima disso o cliente paga. */
  parcelas_sem_juros?: number;
}

export interface FolhaColaboradorPrevia {
  usuario_id: string;
  nome: string;
  cargo?: string | null;
  salario_base: number;
  vale_transporte: number;
  vale_refeicao: number;
  comissao_servico_pct: number;
  comissao_peca_pct: number;
  comissao_servico: number;
  comissao_peca: number;
  total_comissoes: number;
  horas_extras: number;
  valor_horas_extras: number;
  total_liquido: number;
}

export interface FolhaPrevia {
  mes_referencia: string;
  total_funcionarios: number;
  valor_total_folha: number;
  colaboradores: FolhaColaboradorPrevia[];
}

export interface LogAuditoria {
  id: string;
  empresa_id: string;
  tabela: string;
  operacao: 'INSERT' | 'UPDATE' | 'DELETE' | string;
  registro_id: string;
  usuario_id?: string | null;
  dados_antes?: Record<string, unknown> | null;
  dados_depois?: Record<string, unknown> | null;
  criado_em: string;
}

export type CicloAssinatura = 'MENSAL' | 'ANUAL';
export type FormaCheckoutAssinatura = 'CARTAO' | 'PIX';

export interface PlanoCatalogo {
  id?: string | null;
  slug: string;
  nome: string;
  descricao?: string | null;
  valor_mensal: number;
  valor_anual?: number | null;
  dias_gratis: number;
  dias_carencia: number;
  max_funcionarios?: number | null;
  max_notas_mes?: number | null;
  max_os_mes?: number | null;
  recursos: Record<string, boolean>;
  visivel_publico: boolean;
  padrao_onboarding: boolean;
}

export interface AssinaturaResumo {
  id?: string | null;
  empresa_id: string;
  plano_slug: string;
  plano_nome: string;
  plano?: PlanoCatalogo | null;
  plano_proximo?: PlanoCatalogo | null;
  status: 'TESTE' | 'ATIVA' | 'ATRASADA' | 'CANCELADA' | string;
  status_efetivo: 'TESTE' | 'ATIVA' | 'ATRASADA' | 'CANCELADA' | string;
  ciclo: CicloAssinatura;
  valor_atual: number;
  inicio?: string | null;
  fim?: string | null;
  dias_restantes?: number | null;
  teste_expirado: boolean;
  aviso_inadimplencia: boolean;
  cancelamento_agendado: boolean;
  motivo_cancelamento?: string | null;
  detalhes_cancelamento?: Record<string, unknown> | null;
  cancelado_em?: string | null;
  gateway_provedor?: string | null;
  gateway_subscription_id?: string | null;
  limites_override?: Record<string, unknown>;
  limites_efetivos: {
    max_funcionarios?: number | null;
    max_notas_mes?: number | null;
    max_os_mes?: number | null;
    recursos: Record<string, boolean>;
  };
  consumo: {
    funcionarios_ativos: number;
    max_funcionarios?: number | null;
    max_notas_mes?: number | null;
  };
}

export interface AssinaturaPagamento {
  id: string;
  competencia: string;
  valor: number;
  status: 'PENDENTE' | 'PAGO' | 'FALHOU' | 'ESTORNADO' | string;
  forma_pagamento?: string | null;
  ciclo?: string | null;
  checkout_url?: string | null;
  pago_em?: string | null;
  created_at: string;
}

export interface AssinaturaDetalhadaResponse {
  assinatura: AssinaturaResumo;
  planos_disponiveis: PlanoCatalogo[];
  pagamentos: AssinaturaPagamento[];
}

export interface ConfirmarSessaoCheckoutResponse {
  status: 'PAGO' | 'AGUARDANDO_BOLETO' | 'AGUARDANDO_PIX' | 'REQUER_ACAO_3DS' | 'PENDENTE';
  ja_confirmado?: boolean;
  plano_nome: string;
  ciclo: CicloAssinatura;
  valor: number;
  forma_pagamento: string;
  fim?: string | null;
  redirect_url?: string | null;
  boleto?: {
    linha_digitavel?: string | null;
    pdf_url?: string | null;
    hosted_url?: string | null;
    expira_em?: number | null;
  } | null;
  pix?: {
    copia_cola?: string | null;
    qr_code_url?: string | null;
    hosted_url?: string | null;
    expira_em?: number | null;
  } | null;
  detalhes: AssinaturaDetalhadaResponse;
}

export interface CancelarAssinaturaPayload {
  motivo_principal: string;
  submotivo?: string;
  o_que_faltou?: string;
  comentario?: string;
  aceita_contato: boolean;
}

export interface AssinaturaAdminItem {
  empresa: {
    id: string;
    nome_fantasia: string;
    cnpj?: string | null;
    email?: string | null;
    telefone?: string | null;
    ativo: boolean;
  };
  assinatura: AssinaturaResumo;
}


// ============================================================================
// Módulo Fiscal, Kardex e Histórico de OS
// ============================================================================

export type TipoHistoricoOS =
  | 'OS_ABERTA'
  | 'STATUS_ALTERADO'
  | 'MECANICO_ATRIBUIDO'
  | 'ITEM_ADICIONADO'
  | 'ITEM_EDITADO'
  | 'ITEM_REMOVIDO'
  | 'XML_IMPORTADO'
  | 'NFE_EMITIDA'
  | 'NFSE_EMITIDA'
  | 'NOTA_CANCELADA'
  | 'PAGAMENTO_CONFIRMADO';

export interface OSHistoricoItem {
  id: number;
  empresa_id: string;
  os_id: string;
  usuario_id?: string | null;
  autor_nome: string;
  tipo: TipoHistoricoOS;
  descricao: string;
  detalhes?: Record<string, unknown> | null;
  created_at: string;
}

export interface EstoqueMovimentacao {
  id: string;
  empresa_id: string;
  estoque_id: string;
  tipo: 'ENTRADA_NFE' | 'ENTRADA_MANUAL' | 'SAIDA_OS' | 'ESTORNO_OS' | 'AJUSTE';
  quantidade: number;
  custo_unitario?: number | null;
  nota_entrada_id?: string | null;
  os_id?: string | null;
  nota_numero?: string | null;
  fornecedor_nome?: string | null;
  usuario_nome?: string | null;
  observacao?: string | null;
  created_at: string;
}

export interface XmlPreviewItem {
  selecionado: boolean;
  codigo?: string | null;
  ean?: string | null;
  nome: string;
  categoria: string;
  ncm?: string | null;
  cest?: string | null;
  cfop: string;
  csosn_cst: string;
  origem: number;
  unidade: string;
  quantidade: number;
  custo_unitario: number;
  venda_unitario: number;
  valor_total?: number;
  estoque_id_vinculado?: string | null;
  estoque_nome_atual?: string | null;
  estoque_qtd_atual?: number;
}

export interface XmlPreviewResponse {
  chave_acesso: string;
  numero: string;
  serie: string;
  fornecedor_cnpj: string;
  fornecedor_nome: string;
  data_emissao: string;
  valor_total: number;
  ja_importada: boolean;
  margem_padrao_pct: number;
  xml_conteudo?: string;
  itens: XmlPreviewItem[];
}

export interface FiscalConfig {
  empresa_id: string;
  nome_fantasia: string;
  razao_social: string;
  cnpj: string;
  inscricao_estadual: string;
  inscricao_municipal: string;
  regime_tributario: number;
  cep: string;
  logradouro: string;
  numero_endereco: string;
  complemento: string;
  bairro: string;
  cidade_ibge: string;
  uf: string;
  cnae_principal: string;
  item_lista_servico: string;
  serie_nfe: number;
  proximo_numero_nfe: number;
  serie_nfse: string;
  proximo_numero_nfse: number;
  fiscal_provider: string;
  fiscal_provider_id?: string | null;
  fiscal_ambiente: 'HOMOLOGACAO' | 'PRODUCAO';
  aliquota_simples?: number | null;
  certificado_ativo: boolean;
  certificado_validade?: string | null;
  certificado_titular?: string | null;
  pronto_para_emitir: boolean;
}

export type FiscalConfigUpdateInput = Partial<{
  inscricao_estadual: string;
  inscricao_municipal: string;
  regime_tributario: number;
  cep: string;
  logradouro: string;
  numero_endereco: string;
  complemento: string;
  bairro: string;
  cidade_ibge: string;
  uf: string;
  cnae_principal: string;
  item_lista_servico: string;
  serie_nfe: number;
  proximo_numero_nfe: number;
  serie_nfse: string;
  proximo_numero_nfse: number;
  fiscal_ambiente: 'HOMOLOGACAO' | 'PRODUCAO';
  aliquota_simples?: number | null;
}>;

export interface NotaFiscalItem {
  id: string;
  empresa_id: string;
  os_id?: string | null;
  cliente_id?: string | null;
  tipo: 'NFE' | 'NFSE';
  ambiente: 'HOMOLOGACAO' | 'PRODUCAO';
  status: 'RASCUNHO' | 'PROCESSANDO' | 'AUTORIZADA' | 'REJEITADA' | 'CANCELADA';
  numero?: number | null;
  serie?: string | null;
  chave_acesso?: string | null;
  codigo_verificacao?: string | null;
  protocolo?: string | null;
  valor_total: number;
  motivo_rejeicao?: string | null;
  motivo_cancelamento?: string | null;
  tem_pdf: boolean;
  tem_xml: boolean;
  autorizada_em?: string | null;
  cancelada_em?: string | null;
  created_at: string;
  cliente_nome?: string | null;
  veiculo_placa?: string | null;
}

export interface NotasFiscaisListResponse {
  items: NotaFiscalItem[];
  total: number;
  skip: number;
  limit: number;
  resumo: {
    total_pecas_nfe: number;
    total_servicos_nfse: number;
    autorizadas: number;
    pendentes_ou_rejeitadas: number;
  };
}

export interface PrecheckEmissaoOS {
  os_id: string;
  status_os: string;
  ambiente: 'HOMOLOGACAO' | 'PRODUCAO';
  cliente: Cliente;
  cliente_pendencias: string[];
  oficina_pendencias: string[];
  plano_bloqueado_motivo?: string | null;
  tem_pecas: boolean;
  tem_servicos: boolean;
  total_pecas: number;
  total_servicos: number;
  itens_sem_ncm: string[];
  itens_sem_lastro_xml: string[];
  pode_confirmar_sem_lastro: boolean;
  notas_existentes: NotaFiscalItem[];
}

export interface ConviteEquipeInfo {
  oficina: string;
  cargo: CargoUsuario;
  nome: string;
  email: string;
  telefone: string;
  expira_em: string;
}

/** Filtro inicial da lista de OS vindo do Radar: período e/ou várias etapas ("ORCAMENTO,EXECUCAO"). */
export interface FiltroOSInicial {
  status?: string;
  rotulo?: string;
  dataInicio?: string;
  dataFim?: string;
}

// ===== Agenda (espelha modules/agenda: schemas.py e service.py) =====
export type VisaoAgenda = 'dia' | 'semana' | 'mes';

/** Chaves "0".."6" (0 = domingo); horários "HH:MM". */
export interface DiaGradeAgenda {
  ativo: boolean;
  inicio: string | null;
  fim: string | null;
  almoco_inicio: string | null;
  almoco_fim: string | null;
}

export interface AgendaConfig {
  id: string;
  empresa_id: string;
  vagas: number;
  grade_semanal: Record<string, DiaGradeAgenda>;
  exibir_sabado: boolean;
  exibir_domingo: boolean;
  antecedencia_min_horas: number;
  janela_max_dias: number;
  trabalhar_feriados: boolean;
  link_publico_ativo: boolean;
  slug_publico: string | null;
  mensagem_confirmacao: string | null;
  tv_ativo: boolean;
  updated_at: string;
}

export type AgendaConfigUpdateInput = Partial<
  Pick<
    AgendaConfig,
    | 'vagas'
    | 'grade_semanal'
    | 'exibir_sabado'
    | 'exibir_domingo'
    | 'antecedencia_min_horas'
    | 'janela_max_dias'
    | 'trabalhar_feriados'
    | 'link_publico_ativo'
    | 'slug_publico'
    | 'mensagem_confirmacao'
  >
>;

export interface TipoAtendimento {
  id: string;
  empresa_id: string;
  nome: string;
  duracao_min: number;
  ativo: boolean;
  ordem: number;
}

export interface TipoAtendimentoInput {
  nome: string;
  duracao_min: number;
  ordem?: number;
}

export type TipoEventoAgenda = 'CHEGADA' | 'RESERVA' | 'BLOQUEIO' | 'ABERTURA';
export type StatusEventoAgenda = 'CONFIRMADO' | 'CHEGOU' | 'CANCELADO' | 'NAO_COMPARECEU' | 'REVOGADO';

export interface EventoAgenda {
  id: string;
  empresa_id: string;
  tipo: TipoEventoAgenda;
  /** ISO com fuso. */
  inicio: string;
  fim: string;
  status: StatusEventoAgenda;
  origem: 'OFICINA' | 'LINK_PUBLICO';
  cliente_nome: string | null;
  carro: string | null;
  problema: string | null;
  telefone: string | null;
  placa: string | null;
  tipo_atendimento_id: string | null;
  mecanico_id: string | null;
  cliente_id: string | null;
  veiculo_id: string | null;
  os_id: string | null;
  /** Número da OS vinculada (reserva); null sem OS. */
  os_numero: number | null;
  motivo: string | null;
  criado_por: string | null;
  created_at: string;
  updated_at: string;
}

/** Corpo de POST /agenda/{empresa}/eventos. CHEGADA exige cliente_nome, carro e problema; RESERVA, os_id e fim; BLOQUEIO/ABERTURA, fim. */
export interface EventoAgendaCreateInput {
  tipo: TipoEventoAgenda;
  inicio: string;
  fim?: string;
  tipo_atendimento_id?: string;
  cliente_nome?: string;
  carro?: string;
  problema?: string;
  telefone?: string;
  placa?: string;
  mecanico_id?: string;
  os_id?: string;
  motivo?: string;
  /** Confirma o que o 409 avisou (lotado, fora do horário, bloqueado). */
  forcar?: boolean;
}

/** Corpo de PUT /agenda/{empresa}/eventos/{id}. `liberar_agora`: encerra a reserva neste instante (ainda não começou = cancela). */
export interface EventoAgendaUpdateInput {
  inicio?: string;
  fim?: string;
  status?: StatusEventoAgenda;
  cliente_nome?: string;
  carro?: string;
  problema?: string;
  telefone?: string | null;
  placa?: string | null;
  mecanico_id?: string | null;
  tipo_atendimento_id?: string | null;
  motivo?: string | null;
  liberar_agora?: boolean;
  forcar?: boolean;
}

export interface ChegouAgendaInput {
  telefone: string;
  placa: string;
  ocupar_vaga?: 'FIM_DO_DIA' | 'MAIS_1_DIA' | 'NAO';
}

export interface ChegouAgendaResposta {
  os_id: string;
  numero: number;
  reaproveitada: boolean;
  /** Ex.: "Veículo cadastrado em nome de Fulano". */
  aviso: string | null;
}

export interface AgendaFolga {
  id: string;
  usuario_id: string;
  usuario_nome: string | null;
  /** ATESTADO já chega como "AUSENTE". */
  tipo: 'FERIAS' | 'FOLGA' | 'AUSENTE' | 'PLANTAO';
  data_inicio: string;
  data_fim: string;
}

/** OS aberta no período sem chegada vinculada. Sem campos financeiros. */
export interface AgendaOSSemAgendamento {
  id: string;
  numero: number;
  placa: string | null;
  modelo: string | null;
  cliente_nome: string | null;
  status: StatusOS;
  data_abertura: string;
}

export interface FeriadoAgenda {
  data: string;
  nome: string;
  aberto: boolean;
}

export interface CalendarioResposta {
  eventos: EventoAgenda[];
  sem_agendamento: AgendaOSSemAgendamento[];
  folgas: AgendaFolga[];
  /** Feriados do período para a cidade da oficina; `aberto` = a oficina escolheu trabalhar nesse dia. */
  feriados: FeriadoAgenda[];
  /** A oficina ainda não informou a cidade: só entram feriados nacionais e estaduais. */
  sem_cidade: boolean;
}

/** `detail` do 409 de criar/atualizar evento: reenviar com `forcar: true` para confirmar. */
export interface ConflitoAgenda {
  avisos: ('LOTADO' | 'FECHADO' | 'BLOQUEADO' | 'FERIADO')[];
  mensagem: string;
}

// ---- Modo TV (payload público, só lista branca: sem valores nem contato) ----
export type EtapaTV = 'ORCAMENTO' | 'AGUARDANDO_PECA' | 'EXECUCAO' | 'FINALIZADO';
export interface CartaoTV {
  numero: number | null;
  placa: string | null;
  modelo: string | null;
  cliente_primeiro_nome: string | null;
  mecanico_nome: string | null;
  desde: string | null;
}
export interface ChegadaTV {
  inicio: string;
  cliente_primeiro_nome: string | null;
  carro: string | null;
  problema: string | null;
  placa: string | null;
  status: StatusEventoAgenda;
  origem: 'OFICINA' | 'LINK_PUBLICO';
}
export interface PayloadTV {
  oficina: { nome: string };
  agora: string;
  vagas: { ocupadas: number; total: number };
  patio: Record<EtapaTV, CartaoTV[]>;
  hoje: ChegadaTV[];
  semana: { dia: string; chegadas: ChegadaTV[] }[];
  novos: ChegadaTV[];
}

export type SessaoTV =
  | { estado: 'PENDENTE'; codigo: string; expira_em: string }
  | { estado: 'CONECTADA'; dados: PayloadTV };
export interface SessaoTVAberta {
  id: string;
  pareado_em: string | null;
  ultimo_acesso: string | null;
}

/** Link público de agendamento (sem login): só o que o cliente precisa saber da oficina. */
export interface OficinaPublica {
  nome: string;
  endereco: string | null;
  /** Só dígitos, com DDD (pode vir sem o 55). */
  whatsapp: string;
  tipos: { id: string; nome: string; duracao_min: number }[];
  janela_max_dias: number;
}

export type StatusDiaPublico = 'LIVRE' | 'LOTADO' | 'FECHADO' | 'FERIADO';

export interface AgendarPublicoInput {
  tipo_id?: string;
  /** `AAAA-MM-DD` */
  data: string;
  /** `HH:MM` (Brasília) */
  hora: string;
  cliente_nome: string;
  telefone: string;
  carro: string;
  problema: string;
  placa?: string;
}

export interface AgendarPublicoResposta {
  id: string;
  inicio: string;
  fim: string;
  oficina_whatsapp: string;
  mensagem_confirmacao: string;
}

export interface NovosAgenda {
  total: number;
  eventos: EventoAgenda[];
}

export type TipoOficina = 'MECANICA' | 'FUNILARIA' | 'ESTETICA' | 'ELETRICA' | 'VARIAS';

/** Respostas do onboarding; tudo é opcional (pergunta pulada = padrão). `almoco: null` = sem almoço. */
export interface OnboardingRespostas {
  tipo_oficina?: TipoOficina;
  vagas?: number;
  dias?: 'SEG_SEX' | 'SEG_SAB' | 'TODOS';
  horario?: { inicio: string; fim: string };
  almoco?: { inicio: string; fim: string } | null;
  trabalhar_feriados?: boolean;
  link_publico?: boolean;
}
