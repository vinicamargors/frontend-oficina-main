import { useEffect, useState } from 'react';
import { Check, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { formatBRL } from '../lib/format';
import { api } from '../api/client';
import { Button, CLASSE_CAMPO } from './ui';
import { Folha } from './Folha';
import {
  BlocoNotaCompra,
  CamposFiscaisPeca,
  FISCAL_VAZIO,
  NOTA_VAZIA,
  camposFiscaisEstoque,
  ncmValido,
  notaIniciada,
  payloadNotaCompra,
  problemaNota,
  type FiscalPeca,
  type NotaCompra,
} from './DadosFiscaisPeca';

type Linha = { nome: string; codigo: string; quantidade: string; custo: string; venda: string; fiscal: FiscalPeca; abrirFiscal: boolean };

const novaLinha = (): Linha => ({ nome: '', codigo: '', quantidade: '1', custo: '', venda: '', fiscal: FISCAL_VAZIO, abrirFiscal: false });
const num = (v: string) => Math.max(0, parseFloat(v.replace(',', '.')) || 0);

/**
 * CSV/planilha colada: nome;codigo;quantidade;custo;venda;ncm;cfop;csosn;origem;unidade
 * (separador ; , ou tab; cabeçalho opcional; só o nome é obrigatório).
 */
/** Separador da linha: tab (colado do Excel), senão ;, senão vírgula. Só ele divide, para "10,50" seguir inteiro. */
function dividirLinha(linha: string): string[] {
  const sep = linha.includes('\t') ? '\t' : linha.includes(';') ? ';' : ',';
  const campos: string[] = [];
  let atual = '';
  let aspas = false;
  for (const ch of linha) {
    if (ch === '"') aspas = !aspas;
    else if (ch === sep && !aspas) {
      campos.push(atual.trim());
      atual = '';
    } else atual += ch;
  }
  campos.push(atual.trim());
  return campos;
}

export function lerCsvLote(texto: string): Linha[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map(dividirLinha)
    .filter((c, i) => !(i === 0 && /^nome$/i.test(c[0])))
    .filter((c) => c[0])
    .map(([nome, codigo = '', quantidade = '1', custo = '', venda = '', ncm = '', cfop = '', csosn = '', origem = '', unidade = '']) => ({
      nome,
      codigo,
      quantidade: quantidade || '1',
      custo,
      venda,
      fiscal: {
        ncm,
        cfop: cfop || FISCAL_VAZIO.cfop,
        csosn: csosn || FISCAL_VAZIO.csosn,
        origem: origem || FISCAL_VAZIO.origem,
        unidade: unidade || FISCAL_VAZIO.unidade,
      },
      abrirFiscal: Boolean(ncm),
    }));
}

export function ModalEstoqueLote({
  aberto,
  empresaId,
  categorias,
  rotuloCategoria,
  mostrarCusto,
  aoFechar,
  aoConcluir,
}: {
  aberto: boolean;
  empresaId: string;
  categorias: string[];
  rotuloCategoria: (c: string) => string;
  mostrarCusto: boolean;
  aoFechar: () => void;
  aoConcluir: (msg: string) => void;
}) {
  const [linhas, setLinhas] = useState<Linha[]>([novaLinha()]);
  const [categoria, setCategoria] = useState(categorias[0] || 'PECAS');
  const [mostrarNota, setMostrarNota] = useState(false);
  const [nota, setNota] = useState<NotaCompra>(NOTA_VAZIA);
  const [csv, setCsv] = useState('');
  const [mostrarCsv, setMostrarCsv] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (categorias.length && !categorias.includes(categoria)) setCategoria(categorias[0]);
  }, [categorias, categoria]);

  const mudar = (i: number, parcial: Partial<Linha>) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...parcial } : l)));
  const limpar = () => {
    setLinhas([novaLinha()]);
    setNota(NOTA_VAZIA);
    setMostrarNota(false);
    setCsv('');
    setMostrarCsv(false);
    setErro(null);
  };
  const fechar = () => {
    limpar();
    aoFechar();
  };

  const aplicarCsv = (texto: string) => {
    const lidas = lerCsvLote(texto);
    if (!lidas.length) {
      setErro('Nenhuma linha com nome de peça encontrada no CSV.');
      return;
    }
    setLinhas((ls) => [...ls.filter((l) => l.nome.trim()), ...lidas]);
    setCsv('');
    setMostrarCsv(false);
    setErro(null);
  };

  const salvar = async () => {
    const validas = linhas.filter((l) => l.nome.trim());
    if (!validas.length) {
      setErro('Preencha ao menos uma peça.');
      return;
    }
    const itens = validas.map((l) => ({
      nome: l.nome,
      categoria,
      codigo: l.codigo,
      quantidade: Math.floor(num(l.quantidade)),
      custo: num(l.custo),
      venda: num(l.venda),
      minimo: 5,
      fiscal: l.fiscal,
    }));
    const comNota = mostrarNota && notaIniciada(nota);
    if (comNota) {
      const problema =
        problemaNota(nota) ||
        (itens.find((i) => i.quantidade < 1) ? 'Com nota de compra, toda peça precisa de quantidade de pelo menos 1.' : null) ||
        (itens.find((i) => i.custo <= 0) ? `Informe o custo de "${itens.find((i) => i.custo <= 0)!.nome}" (valor unitário na nota).` : null) ||
        (validas.find((l) => !ncmValido(l.fiscal.ncm)) ? `Informe o NCM (8 números) de "${validas.find((l) => !ncmValido(l.fiscal.ncm))!.nome}".` : null);
      if (problema) {
        setErro(problema);
        return;
      }
    }
    setSalvando(true);
    setErro(null);
    try {
      if (comNota) {
        await api.importarXmlEstoque(empresaId, payloadNotaCompra(nota, itens));
        limpar();
        aoConcluir(`${itens.length} peça(s) cadastrada(s) com a nota de compra nº ${nota.numero.trim()}.`);
      } else {
        const falhas: { k: number; msg: string }[] = [];
        for (const [k, i] of itens.entries()) {
          try {
            await api.criarItemEstoque({
              nome: i.nome,
              categoria: i.categoria,
              codigo: i.codigo.trim() || null,
              quantidade: i.quantidade,
              custo: i.custo,
              venda: i.venda,
              minimo_alerta: i.minimo,
              empresa_id: empresaId,
              ...(validas[k].abrirFiscal ? camposFiscaisEstoque(i.fiscal) : {}),
            });
          } catch (e) {
            falhas.push({ k, msg: `${i.nome}: ${(e as Error).message}` });
          }
        }
        if (falhas.length) {
          // Mantém só as que falharam na tela para corrigir e reenviar.
          setLinhas(falhas.map((f) => validas[f.k]));
          setErro(`${itens.length - falhas.length} cadastrada(s); ${falhas.length} com erro: ${falhas.map((f) => f.msg).join(' · ')}`);
          return;
        }
        limpar();
        aoConcluir(`${itens.length} peça(s) cadastrada(s) no estoque.`);
      }
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível cadastrar as peças.');
    } finally {
      setSalvando(false);
    }
  };

  const preenchidas = linhas.filter((l) => l.nome.trim());
  const custoTotal = preenchidas.reduce((t, l) => t + Math.floor(num(l.quantidade)) * num(l.custo), 0);
  const COLUNAS = mostrarCusto
    ? 'sm:grid-cols-[minmax(0,1fr)_7rem_4rem_6rem_6rem_5.5rem_2.25rem]'
    : 'sm:grid-cols-[minmax(0,1fr)_7rem_4rem_6rem_5.5rem_2.25rem]';

  return (
    <Folha aberto={aberto} titulo="Cadastrar peças em lote" tamanho="xl" fecharNoFundo={false} focoInicial="primeiro-campo" aoCancelar={fechar} bloquearFechar={salvando}>
      <div className="space-y-5">
        <p className="text-sm text-ink-muted">Uma linha por peça. Só o nome é obrigatório; o resto você completa depois se quiser.</p>

        {erro && (
          <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
            {erro}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            Categoria
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={`${CLASSE_CAMPO} w-44`}>
              {categorias.map((c) => (
                <option key={c} value={c}>
                  {rotuloCategoria(c)}
                </option>
              ))}
            </select>
          </label>
          <Button variante="fantasma" tamanho="sm" icone={ClipboardPaste} aria-expanded={mostrarCsv} onClick={() => setMostrarCsv((v) => !v)}>
            Colar do Excel ou CSV
          </Button>
        </div>

        {mostrarCsv && (
          <div className="space-y-3 rounded-xl bg-sunken p-4">
            <p className="text-xs text-ink-muted">
              Copie as linhas da planilha e cole aqui. Ordem das colunas: nome, código, quantidade, custo, venda, NCM, CFOP, CSOSN, origem, unidade.
            </p>
            <textarea
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              rows={4}
              placeholder={'Filtro de óleo Fram\tPH5949\t4\t25,50\t39,90\t84212300'}
              className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs tabular-nums text-ink placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              aria-label="Linhas copiadas da planilha"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button tamanho="sm" onClick={() => aplicarCsv(csv)} disabled={!csv.trim()}>
                Adicionar à lista
              </Button>
              <label className="cursor-pointer text-sm text-ink-muted underline underline-offset-4 hover:text-ink focus-within:text-ink">
                abrir arquivo .csv
                <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => void e.target.files?.[0]?.text().then(aplicarCsv)} />
              </label>
            </div>
          </div>
        )}

        <div>
          <div className={`hidden gap-2 px-1 pb-2 text-xs font-medium text-ink-muted sm:grid ${COLUNAS}`} aria-hidden="true">
            <span>Peça</span>
            <span>Código</span>
            <span className="text-right">Qtd</span>
            {mostrarCusto && <span className="text-right">Custo</span>}
            <span className="text-right">Venda</span>
            <span className="text-center">Fiscal</span>
            <span />
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {linhas.map((l, i) => {
              const ncmOk = ncmValido(l.fiscal.ncm);
              return (
                <li key={i} className="py-2.5">
                  <div className={`grid grid-cols-4 items-center gap-2 ${COLUNAS}`}>
                    <input aria-label={`Nome da peça, linha ${i + 1}`} value={l.nome} onChange={(e) => mudar(i, { nome: e.target.value })} placeholder="Nome da peça" maxLength={200} className={`${CLASSE_CAMPO} col-span-4 sm:col-span-1`} />
                    <input aria-label={`Código, linha ${i + 1}`} value={l.codigo} onChange={(e) => mudar(i, { codigo: e.target.value })} placeholder="Código" maxLength={50} className={`${CLASSE_CAMPO} uppercase`} />
                    <input aria-label={`Quantidade, linha ${i + 1}`} inputMode="numeric" value={l.quantidade} onChange={(e) => mudar(i, { quantidade: e.target.value })} className={`${CLASSE_CAMPO} text-right tabular-nums`} />
                    {mostrarCusto && (
                      <input aria-label={`Custo unitário, linha ${i + 1}`} inputMode="decimal" value={l.custo} onChange={(e) => mudar(i, { custo: e.target.value })} placeholder="0,00" className={`${CLASSE_CAMPO} text-right tabular-nums`} />
                    )}
                    <input aria-label={`Preço de venda, linha ${i + 1}`} inputMode="decimal" value={l.venda} onChange={(e) => mudar(i, { venda: e.target.value })} placeholder="0,00" className={`${CLASSE_CAMPO} text-right tabular-nums`} />
                    <button
                      type="button"
                      aria-expanded={l.abrirFiscal}
                      aria-label={`Dados fiscais, linha ${i + 1}`}
                      onClick={() => mudar(i, { abrirFiscal: !l.abrirFiscal })}
                      className={`inline-flex h-9 items-center justify-center gap-1 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                        ncmOk ? 'bg-success/15 text-success' : 'bg-muted text-ink-muted hover:text-ink'
                      }`}
                    >
                      {ncmOk ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                      {ncmOk ? 'Pronto' : 'Dados'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remover linha ${i + 1}`}
                      disabled={salvando}
                      onClick={() => setLinhas((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [novaLinha()]))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-danger/10 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                  {l.abrirFiscal && (
                    <div className="mt-2.5 rounded-lg bg-sunken p-3">
                      <CamposFiscaisPeca valor={l.fiscal} aoMudar={(f) => mudar(i, { fiscal: f })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Button variante="fantasma" tamanho="sm" icone={Plus} className="mt-2" onClick={() => setLinhas((ls) => [...ls, novaLinha()])}>
            Adicionar linha
          </Button>
        </div>

        {mostrarCusto && (
          <div className="space-y-2">
            <BlocoNotaCompra
              aberto={mostrarNota}
              aoAlternar={() => {
                if (!mostrarNota) setLinhas((ls) => ls.map((l) => ({ ...l, abrirFiscal: l.abrirFiscal || !ncmValido(l.fiscal.ncm) })));
                setMostrarNota((v) => !v);
              }}
              valor={nota}
              aoMudar={setNota}
            />
            {!mostrarNota && linhas.some((l) => l.fiscal.ncm.trim()) && (
              <p className="px-1 text-xs text-ink-muted">Sem a nota de compra, as peças entram sem lastro fiscal.</p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted tabular-nums">
            <span className="font-semibold text-ink">{preenchidas.length}</span> {preenchidas.length === 1 ? 'peça' : 'peças'}
            {mostrarCusto && custoTotal > 0 && <> · custo total <span className="font-semibold text-ink">{formatBRL(custoTotal)}</span></>}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variante="secundario" onClick={fechar} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={() => void salvar()} carregando={salvando} disabled={!preenchidas.length}>
              {salvando ? 'Salvando…' : mostrarNota && notaIniciada(nota) ? 'Lançar nota e peças' : 'Salvar peças'}
            </Button>
          </div>
        </div>
      </div>
    </Folha>
  );
}
