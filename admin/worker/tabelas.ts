/** Tabelas do explorador: onde a busca textual procura, por qual coluna ordena e se filtra por oficina. */
export const TABELAS: Record<string, { busca: string[]; ordem: string; empresa?: boolean }> = {
  ordens_servico: { busca: ['status', 'descricao_problema', 'forma_pagamento'], ordem: 'data_abertura', empresa: true },
  os_itens: { busca: ['nome_item', 'tipo'], ordem: 'criado_em', empresa: true },
  os_historico: { busca: ['autor_nome', 'descricao', 'tipo'], ordem: 'created_at', empresa: true },
  clientes: { busca: ['nome', 'telefone', 'email', 'cpf_cnpj'], ordem: 'criado_em', empresa: true },
  veiculos: { busca: ['placa', 'modelo', 'marca'], ordem: 'criado_em', empresa: true },
  estoque: { busca: ['nome', 'codigo', 'categoria'], ordem: 'updated_at', empresa: true },
  estoque_movimentacoes: { busca: ['tipo', 'observacao'], ordem: 'created_at', empresa: true },
  empresas: { busca: ['nome_fantasia', 'razao_social', 'cnpj', 'email'], ordem: 'created_at' },
  usuarios: { busca: ['nome', 'email', 'telefone', 'cargo'], ordem: 'criado_em', empresa: true },
  assinaturas: { busca: ['plano', 'status'], ordem: 'updated_at', empresa: true },
  assinatura_pagamentos: { busca: ['status', 'forma_pagamento', 'gateway_payment_id'], ordem: 'created_at' },
  planos: { busca: ['slug', 'nome'], ordem: 'ordem_exibicao' },
  notas_fiscais: { busca: ['status', 'tipo', 'chave_acesso', 'motivo_rejeicao'], ordem: 'created_at', empresa: true },
  notas_entrada: { busca: ['fornecedor_nome', 'numero', 'chave_acesso'], ordem: 'created_at', empresa: true },
  transacoes_financeiras: { busca: ['descricao', 'categoria', 'status'], ordem: 'created_at', empresa: true },
  agenda_eventos: { busca: ['cliente_nome', 'placa', 'status', 'telefone'], ordem: 'created_at', empresa: true },
  bot_consumo_ia: { busca: ['tipo_entrada', 'intencao_detectada'], ordem: 'created_at', empresa: true },
  audit_logs: { busca: ['tabela', 'operacao', 'registro_id'], ordem: 'criado_em', empresa: true },
};

/** Nunca saem do explorador (hash de token) ou só pesam na tela (XML da nota, imagem em base64). */
const OCULTAS = /(_hash|^xml_conteudo|^logo_b64)$/;

export function limparLinha(l: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(l).filter(([k]) => !OCULTAS.test(k)));
}

/** Filtro `or=` do PostgREST. Tira os caracteres que têm significado na sintaxe dele. */
export function filtroBusca(colunas: string[], termo: string): string | null {
  const t = termo.replace(/[,()"\\*%:]/g, ' ').trim().slice(0, 80);
  return t ? `(${colunas.map((c) => `${c}.ilike."*${t}*"`).join(',')})` : null;
}
