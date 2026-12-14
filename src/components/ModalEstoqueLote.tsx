import { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { api } from '../api/client';
import { Button, CLASSE_CAMPO } from './ui';
import { Folha } from './Folha';
import {
  CamposFiscaisPeca,
  CamposNotaCompra,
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

  return (
    <Folha aberto={aberto} titulo="Cadastrar peças em lote" tamanho="lg" fecharNoFundo={false} focoInicial="primeiro-campo" aoCancelar={fechar} bloquearFechar={salvando}>
      <div className="space-y-4">
        {erro && (
          <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
            {erro}
          </p>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
            Categoria de todas
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={CLASSE_CAMPO}>
              {categorias.map((c) => (
                <option key={c} value={c}>
                  {rotuloCategoria(c)}
                </option>
              ))}
            </select>
          </label>
          <Button variante="secundario" tamanho="sm" icone={Upload} onClick={() => setMostrarCsv((v) => !v)}>
            Colar ou abrir CSV
          </Button>
        </div>

        {mostrarCsv && (
          <div className="space-y-2 rounded-xl border border-line-strong p-3">
            <p className="text-xs text-ink-muted">
              Uma peça por linha: <span className="font-mono">nome;codigo;quantidade;custo;venda;ncm;cfop;csosn;origem;unidade</span>. Só o nome é obrigatório. Dá para colar direto do Excel.
            </p>
            <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={4} className={`${CLASSE_CAMPO} font-mono text-xs`} aria-label="Conteúdo CSV" />
            <div className="flex flex-wrap gap-2">
              <Button tamanho="sm" onClick={() => aplicarCsv(csv)} disabled={!csv.trim()}>
                Adicionar linhas
              </Button>
              <label className="cursor-pointer text-xs font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                ou escolher arquivo .csv
                <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => void e.target.files?.[0]?.text().then(aplicarCsv)} />
              </label>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {linhas.map((l, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-line-strong p-3">
              <div className={`grid grid-cols-2 gap-2 ${mostrarCusto ? 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_4.5rem_5.5rem_5.5rem_2rem]' : 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_4.5rem_5.5rem_2rem]'}`}>
                <input aria-label={`Nome da peça ${i + 1}`} value={l.nome} onChange={(e) => mudar(i, { nome: e.target.value })} placeholder="Nome da peça" maxLength={200} className={`${CLASSE_CAMPO} col-span-2 sm:col-span-1`} />
                <input aria-label={`Código ${i + 1}`} value={l.codigo} onChange={(e) => mudar(i, { codigo: e.target.value })} placeholder="Código" maxLength={50} className={`${CLASSE_CAMPO} font-mono uppercase`} />
                <input aria-label={`Quantidade ${i + 1}`} inputMode="numeric" value={l.quantidade} onChange={(e) => mudar(i, { quantidade: e.target.value })} placeholder="Qtd" className={`${CLASSE_CAMPO} tabular-nums`} />
                {mostrarCusto && (
                  <input aria-label={`Custo ${i + 1}`} inputMode="decimal" value={l.custo} onChange={(e) => mudar(i, { custo: e.target.value })} placeholder="Custo" className={`${CLASSE_CAMPO} tabular-nums`} />
                )}
                <input aria-label={`Venda ${i + 1}`} inputMode="decimal" value={l.venda} onChange={(e) => mudar(i, { venda: e.target.value })} placeholder="Venda" className={`${CLASSE_CAMPO} tabular-nums`} />
                <button
                  type="button"
                  aria-label={`Remover linha ${i + 1}`}
                  disabled={salvando}
                  onClick={() => setLinhas((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [novaLinha()]))}
                  className="flex items-center justify-center text-ink-muted hover:text-danger"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                aria-expanded={l.abrirFiscal}
                onClick={() => mudar(i, { abrirFiscal: !l.abrirFiscal })}
                className="text-xs font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                {l.abrirFiscal ? 'Ocultar dados fiscais' : 'Dados fiscais'}
              </button>
              {l.abrirFiscal && <CamposFiscaisPeca valor={l.fiscal} aoMudar={(f) => mudar(i, { fiscal: f })} />}
            </div>
          ))}
          <Button variante="secundario" tamanho="sm" icone={Plus} onClick={() => setLinhas((ls) => [...ls, novaLinha()])}>
            Adicionar linha
          </Button>
        </div>

        {mostrarCusto ? (
        <div className="space-y-3">
          <button
            type="button"
            aria-expanded={mostrarNota}
            onClick={() => {
              setMostrarNota((v) => !v);
              if (!mostrarNota) setLinhas((ls) => ls.map((l) => ({ ...l, abrirFiscal: true })));
            }}
            className="text-xs font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          >
            {mostrarNota ? 'Ocultar nota de compra' : 'Informar dados fiscais (nota de compra)'}
          </button>
          {mostrarNota && (
            <div className="rounded-xl border border-line-strong p-4">
              <CamposNotaCompra valor={nota} aoMudar={setNota} />
            </div>
          )}
          {!mostrarNota && linhas.some((l) => l.fiscal.ncm.trim()) && (
            <p className="text-xs text-ink-muted">Sem a nota de compra, as peças entram sem lastro fiscal.</p>
          )}
        </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={fechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={() => void salvar()} carregando={salvando}>
            {salvando ? 'Salvando…' : `Salvar ${linhas.filter((l) => l.nome.trim()).length || ''} peça(s)`}
          </Button>
        </div>
      </div>
    </Folha>
  );
}
