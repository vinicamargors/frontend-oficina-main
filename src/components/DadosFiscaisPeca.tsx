import { ChevronDown, ReceiptText } from 'lucide-react';
import { CLASSE_CAMPO, Field } from './ui';

/** Dados fiscais da peça, necessários para revender com NF-e. */
export type FiscalPeca = { ncm: string; cfop: string; csosn: string; origem: string; unidade: string };
/** Nota de compra digitada do papel (DANFE): gera o lastro como a importação do XML. */
export type NotaCompra = { chave: string; numero: string; serie: string; cnpj: string; fornecedor: string; data: string };

export const FISCAL_VAZIO: FiscalPeca = { ncm: '', cfop: '5405', csosn: '500', origem: '0', unidade: 'UN' };
export const NOTA_VAZIA: NotaCompra = { chave: '', numero: '', serie: '1', cnpj: '', fornecedor: '', data: '' };

const so = (v: string) => v.replace(/\D/g, '');

/** DV módulo 11 da chave de 44 dígitos (mesma regra do backend). */
export function chaveAcessoValida(chave: string): boolean {
  const c = so(chave);
  if (c.length !== 44) return false;
  let soma = 0;
  [...c.slice(0, 43)].reverse().forEach((d, i) => (soma += Number(d) * (2 + (i % 8))));
  const resto = soma % 11;
  return Number(c[43]) === (resto < 2 ? 0 : 11 - resto);
}

export const notaIniciada = (n: NotaCompra) => Boolean(so(n.chave) || n.numero.trim() || so(n.cnpj) || n.fornecedor.trim());

/** Mensagem do primeiro problema da nota, ou null se ela está completa. */
export function problemaNota(n: NotaCompra): string | null {
  if (!chaveAcessoValida(n.chave)) return 'Chave de acesso inválida: confira os 44 números impressos na nota.';
  if (!n.numero.trim()) return 'Informe o número da nota de compra.';
  if (![11, 14].includes(so(n.cnpj).length)) return 'Informe o CNPJ do fornecedor (14 números).';
  if (!n.fornecedor.trim()) return 'Informe o nome do fornecedor.';
  if (!n.data) return 'Informe a data de emissão da nota.';
  return null;
}

export const ncmValido = (ncm: string) => so(ncm).length === 8;

export function CamposFiscaisPeca({ valor, aoMudar }: { valor: FiscalPeca; aoMudar: (v: FiscalPeca) => void }) {
  const set = (k: keyof FiscalPeca) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => aoMudar({ ...valor, [k]: e.target.value });
  const ncm = so(valor.ncm);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.4fr)_minmax(0,0.7fr)]">
      <Field rotulo="NCM *" erro={ncm.length > 0 && ncm.length !== 8 ? 'São 8 números' : undefined}>
        <input inputMode="numeric" maxLength={10} value={valor.ncm} onChange={set('ncm')} placeholder="8708 30 90" className={`${CLASSE_CAMPO} tabular-nums`} />
      </Field>
      <Field rotulo="CFOP">
        <input inputMode="numeric" maxLength={4} value={valor.cfop} onChange={set('cfop')} className={`${CLASSE_CAMPO} tabular-nums`} />
      </Field>
      <Field rotulo="CSOSN">
        <input inputMode="numeric" maxLength={4} value={valor.csosn} onChange={set('csosn')} className={`${CLASSE_CAMPO} tabular-nums`} />
      </Field>
      <Field rotulo="Origem">
        <select value={valor.origem} onChange={set('origem')} className={CLASSE_CAMPO}>
          <option value="0">Nacional</option>
          <option value="1">Importada direta</option>
          <option value="2">Importada (mercado interno)</option>
        </select>
      </Field>
      <Field rotulo="Unidade">
        <input maxLength={6} value={valor.unidade} onChange={set('unidade')} className={`${CLASSE_CAMPO} uppercase`} />
      </Field>
    </div>
  );
}

export function CamposNotaCompra({ valor, aoMudar }: { valor: NotaCompra; aoMudar: (v: NotaCompra) => void }) {
  const set = (k: keyof NotaCompra) => (e: React.ChangeEvent<HTMLInputElement>) => aoMudar({ ...valor, [k]: e.target.value });
  const chave = so(valor.chave);
  const chaveOk = chaveAcessoValida(chave);
  return (
    <div className="space-y-4">
      <Field
        rotulo="Chave de acesso"
        dica={chaveOk ? 'Chave conferida.' : `${chave.length} de 44 números · fica embaixo do código de barras do DANFE`}
        erro={chave.length === 44 && !chaveOk ? 'Algum número está errado: confira a chave impressa.' : undefined}
      >
        <input
          inputMode="numeric"
          maxLength={60}
          value={valor.chave}
          onChange={set('chave')}
          placeholder="0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000"
          className={`${CLASSE_CAMPO} tabular-nums tracking-wide`}
        />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field rotulo="Número">
          <input inputMode="numeric" value={valor.numero} onChange={set('numero')} className={`${CLASSE_CAMPO} tabular-nums`} />
        </Field>
        <Field rotulo="Série">
          <input value={valor.serie} onChange={set('serie')} className={`${CLASSE_CAMPO} tabular-nums`} />
        </Field>
        <Field rotulo="Emissão">
          <input type="date" value={valor.data} onChange={set('data')} className={CLASSE_CAMPO} />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Field rotulo="CNPJ do fornecedor">
          <input inputMode="numeric" maxLength={18} value={valor.cnpj} onChange={set('cnpj')} placeholder="00.000.000/0000-00" className={`${CLASSE_CAMPO} tabular-nums`} />
        </Field>
        <Field rotulo="Fornecedor">
          <input maxLength={200} value={valor.fornecedor} onChange={set('fornecedor')} placeholder="Razão social" className={CLASSE_CAMPO} />
        </Field>
      </div>
    </div>
  );
}

/** Bloco recolhível "Tenho a nota de compra": mesmo visual no cadastro unitário e no lote. */
export function BlocoNotaCompra({
  aberto,
  aoAlternar,
  valor,
  aoMudar,
}: {
  aberto: boolean;
  aoAlternar: () => void;
  valor: NotaCompra;
  aoMudar: (v: NotaCompra) => void;
}) {
  return (
    <section className="rounded-xl bg-sunken">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={aoAlternar}
        className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-brand">
          <ReceiptText size={18} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Tenho a nota de compra em papel</span>
          <span className="block text-xs text-ink-muted">Digite os dados do DANFE para a peça entrar com lastro e poder ser revendida com NF‑e.</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-ink-muted transition-transform duration-200 ${aberto ? 'rotate-180' : ''}`} />
      </button>
      {aberto && (
        <div className="px-4 pb-4 pt-1">
          <CamposNotaCompra valor={valor} aoMudar={aoMudar} />
        </div>
      )}
    </section>
  );
}

/** Payload do endpoint de importação (o mesmo do XML, sem o arquivo). */
export function payloadNotaCompra(
  nota: NotaCompra,
  itens: { nome: string; categoria: string; codigo: string; quantidade: number; custo: number; venda: number; minimo: number; fiscal: FiscalPeca }[]
) {
  return {
    chave_acesso: so(nota.chave),
    numero: nota.numero.trim(),
    serie: nota.serie.trim() || '1',
    fornecedor_cnpj: so(nota.cnpj),
    fornecedor_nome: nota.fornecedor.trim(),
    data_emissao: nota.data,
    valor_total: Math.round(itens.reduce((s, i) => s + i.quantidade * i.custo, 0) * 100) / 100,
    itens: itens.map((i) => ({
      selecionado: true,
      nome: i.nome.trim(),
      categoria: i.categoria,
      codigo: i.codigo.trim() || null,
      ncm: so(i.fiscal.ncm) || null,
      cfop: so(i.fiscal.cfop) || '5405',
      csosn_cst: so(i.fiscal.csosn) || '500',
      origem: Number(i.fiscal.origem) || 0,
      unidade: (i.fiscal.unidade.trim() || 'UN').toUpperCase(),
      quantidade: i.quantidade,
      custo_unitario: i.custo,
      venda_unitario: i.venda,
      minimo_alerta: i.minimo,
    })),
  };
}

/** Campos fiscais avulsos (sem nota) para o cadastro direto do estoque. */
export function camposFiscaisEstoque(f: FiscalPeca) {
  return {
    ncm: so(f.ncm) || null,
    cfop_padrao: so(f.cfop) || null,
    csosn_cst: so(f.csosn) || null,
    origem: Number(f.origem) || 0,
    unidade: (f.unidade.trim() || 'UN').toUpperCase(),
  };
}
