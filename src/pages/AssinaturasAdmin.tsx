import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { formatBRL, formatData } from '../lib/format';
import {
  AssinaturaAdminItem,
  CicloAssinatura,
  FormaCheckoutAssinatura,
  PlanoCatalogo,
} from '../types';
import { Badge, Button, Field, PageHeader, Panel, Skeleton } from '../components/ui';
import { Folha } from '../components/Folha';

const STATUS_BADGE: Record<string, { texto: string; tom: 'sucesso' | 'alerta' | 'perigo' | 'neutro' }> = {
  TESTE: { texto: 'Teste grátis', tom: 'alerta' },
  ATIVA: { texto: 'Ativa', tom: 'sucesso' },
  ATRASADA: { texto: 'Atrasada / expirada', tom: 'perigo' },
  CANCELADA: { texto: 'Cancelada', tom: 'neutro' },
};

export function AssinaturasAdmin() {
  const [itens, setItens] = useState<AssinaturaAdminItem[]>([]);
  const [planos, setPlanos] = useState<PlanoCatalogo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<string>('TODAS');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal de edição (plano, ciclo, cortesia, override)
  const [editando, setEditando] = useState<AssinaturaAdminItem | null>(null);
  const [editPlano, setEditPlano] = useState('');
  const [editCiclo, setEditCiclo] = useState<CicloAssinatura>('MENSAL');
  const [editStatus, setEditStatus] = useState('ATIVA');
  const [editDiasCortesia, setEditDiasCortesia] = useState('');
  const [editMaxFunc, setEditMaxFunc] = useState('');
  const [salvando, setSalvando] = useState(false);

  // Modal de link de cobrança avulsa
  const [cobrando, setCobrando] = useState<AssinaturaAdminItem | null>(null);
  const [cobValor, setCobValor] = useState('');
  const [cobDesc, setCobDesc] = useState('');
  const [cobForma, setCobForma] = useState<FormaCheckoutAssinatura>('PIX');
  const [cobUrl, setCobUrl] = useState<string | null>(null);
  const [gerandoLink, setGerandoLink] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setCarregando(true);
      setErro(null);
      const res = await api.adminListarAssinaturas();
      setItens(res.itens);
      setPlanos(res.planos);
    } catch (e) {
      setErro((e as Error).message || 'Erro ao carregar assinaturas.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const abrirEdicao = (item: AssinaturaAdminItem) => {
    setEditando(item);
    setEditPlano(item.assinatura.plano_slug);
    setEditCiclo(item.assinatura.ciclo || 'MENSAL');
    setEditStatus(item.assinatura.status || 'ATIVA');
    setEditDiasCortesia('');
    const ov = item.assinatura.limites_override;
    if (ov && 'max_funcionarios' in ov) {
      setEditMaxFunc(ov.max_funcionarios === null ? 'ilimitado' : String(ov.max_funcionarios));
    } else {
      setEditMaxFunc('');
    }
  };

  const salvarEdicao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    setSalvando(true);
    setErro(null);
    setFeedback(null);
    try {
      const overrideLimpo = { ...(editando.assinatura.limites_override || {}) };
      const mf = editMaxFunc.trim().toLowerCase();
      if (mf === '') {
        delete overrideLimpo.max_funcionarios;
      } else if (mf === 'ilimitado' || mf === 'null') {
        overrideLimpo.max_funcionarios = null;
      } else {
        const n = parseInt(mf, 10);
        if (!Number.isNaN(n) && n >= 1) overrideLimpo.max_funcionarios = n;
      }

      await api.adminAtualizarAssinatura(editando.empresa.id, {
        plano_slug: editPlano,
        ciclo: editCiclo,
        status: editStatus,
        dias_cortesia: editDiasCortesia ? parseInt(editDiasCortesia, 10) : undefined,
        limites_override: overrideLimpo,
      });
      setEditando(null);
      setFeedback(`Assinatura de ${editando.empresa.nome_fantasia} atualizada.`);
      await carregar();
    } catch (err) {
      setErro((err as Error).message || 'Erro ao atualizar assinatura.');
    } finally {
      setSalvando(false);
    }
  };

  const gerarCobranca = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cobrando) return;
    setGerandoLink(true);
    setErro(null);
    setCobUrl(null);
    try {
      const val = parseFloat(cobValor.replace(',', '.'));
      const res = await api.adminGerarLinkCobranca(cobrando.empresa.id, {
        valor: val,
        descricao: cobDesc.trim(),
        forma_pagamento: cobForma,
      });
      setCobUrl(res.checkout_url || null);
      setFeedback(`Link gerado para ${cobrando.empresa.nome_fantasia}.`);
      await carregar();
    } catch (err) {
      setErro((err as Error).message || 'Erro ao gerar link de cobrança.');
    } finally {
      setGerandoLink(false);
    }
  };

  const filtrados = itens.filter((item) => {
    const q = busca.trim().toLowerCase();
    if (q) {
      const bateNome = item.empresa.nome_fantasia.toLowerCase().includes(q);
      const bateDoc = (item.empresa.cnpj || '').toLowerCase().includes(q);
      if (!bateNome && !bateDoc) return false;
    }
    if (filtroStatus === 'CANCELAMENTO') return item.assinatura.cancelamento_agendado;
    if (filtroStatus !== 'TODAS') return item.assinatura.status_efetivo === filtroStatus;
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        titulo="Assinaturas e Planos (Master)"
        acoes={
          <Button variante="secundario" icone={RefreshCw} onClick={carregar} disabled={carregando}>
            Atualizar
          </Button>
        }
      />

      {erro && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erro}</span>
        </p>
      )}
      {feedback && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-success/15 px-4 py-3 text-sm font-medium text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar oficina por nome ou CPF/CNPJ…"
          aria-label="Buscar oficina"
          className="h-10 flex-1 rounded-lg border border-line-strong bg-sunken px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        />
        <select
          value={filtroStatus}
          onChange={(e) => setFiltroStatus(e.target.value)}
          aria-label="Filtrar por situação"
          className="h-10 rounded-lg border border-line-strong bg-sunken px-3 text-sm text-ink"
        >
          <option value="TODAS">Todas ({itens.length})</option>
          <option value="ATRASADA">Atrasadas / Teste expirado</option>
          <option value="TESTE">Em teste grátis</option>
          <option value="ATIVA">Ativas</option>
          <option value="CANCELAMENTO">Com pedido de cancelamento</option>
          <option value="CANCELADA">Canceladas</option>
        </select>
      </div>

      {carregando ? (
        <Panel>
          <Skeleton linhas={6} />
        </Panel>
      ) : filtrados.length === 0 ? (
        <Panel>
          <p className="text-sm text-ink-muted">Nenhuma oficina encontrada para o filtro selecionado.</p>
        </Panel>
      ) : (
        <div className="space-y-3">
          {filtrados.map((item) => {
            const { empresa, assinatura: ass } = item;
            const badge = STATUS_BADGE[ass.status_efetivo] ?? { texto: ass.status_efetivo, tom: 'neutro' as const };
            return (
              <Panel key={empresa.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-ink">{empresa.nome_fantasia}</span>
                      <Badge tom={badge.tom}>{badge.texto}</Badge>
                      <Badge tom="neutro">{ass.plano_nome}</Badge>
                      {ass.cancelamento_agendado && <Badge tom="perigo">Cancelamento solicitado</Badge>}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Doc: {empresa.cnpj || 'Não informado'} · Ciclo: {ass.ciclo} · Valor:{' '}
                      {ass.valor_atual > 0 ? formatBRL(ass.valor_atual) : 'Cortesia'} · Usuários:{' '}
                      {ass.consumo.funcionarios_ativos}
                      {ass.consumo.max_funcionarios != null ? `/${ass.consumo.max_funcionarios}` : ' (ilimitado)'}
                      {ass.fim ? ` · Validade: ${formatData(ass.fim)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variante="secundario" tamanho="sm" icone={ShieldCheck} onClick={() => abrirEdicao(item)}>
                      Ajustar plano / cortesia
                    </Button>
                    <Button
                      variante="fantasma"
                      tamanho="sm"
                      icone={CreditCard}
                      onClick={() => {
                        setCobrando(item);
                        setCobValor(String(ass.valor_atual > 0 ? ass.valor_atual : 49.99));
                        setCobDesc(`Mensalidade Mecanify — ${empresa.nome_fantasia}`);
                        setCobForma('PIX');
                        setCobUrl(null);
                      }}
                    >
                      Gerar link
                    </Button>
                  </div>
                </div>

                {ass.motivo_cancelamento && (
                  <div className="rounded-xl bg-danger/10 p-3 text-xs text-danger space-y-1">
                    <div className="font-semibold">Motivo de cancelamento: {ass.motivo_cancelamento}</div>
                    {ass.detalhes_cancelamento && (
                      <div className="text-ink-muted">
                        {String((ass.detalhes_cancelamento as Record<string, unknown>).submotivo || '')}{' '}
                        {(ass.detalhes_cancelamento as Record<string, unknown>).o_que_faltou
                          ? `· Faltou: ${String((ass.detalhes_cancelamento as Record<string, unknown>).o_que_faltou)}`
                          : ''}
                        {(ass.detalhes_cancelamento as Record<string, unknown>).comentario
                          ? `· "${String((ass.detalhes_cancelamento as Record<string, unknown>).comentario)}"`
                          : ''}
                      </div>
                    )}
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      <Folha
        aberto={editando !== null}
        titulo={editando ? `Gerenciar: ${editando.empresa.nome_fantasia}` : 'Gerenciar'}
        aoCancelar={() => setEditando(null)}
        tamanho="lg"
      >
        <form onSubmit={salvarEdicao} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field rotulo="Plano">
              <select value={editPlano} onChange={(e) => setEditPlano(e.target.value)}>
                {planos.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.nome} ({p.valor_mensal > 0 ? formatBRL(p.valor_mensal) : 'Cortesia'})
                  </option>
                ))}
              </select>
            </Field>
            <Field rotulo="Ciclo">
              <select value={editCiclo} onChange={(e) => setEditCiclo(e.target.value as CicloAssinatura)}>
                <option value="MENSAL">Mensal</option>
                <option value="ANUAL">Anual</option>
              </select>
            </Field>
            <Field rotulo="Status">
              <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                <option value="TESTE">Teste grátis</option>
                <option value="ATIVA">Ativa</option>
                <option value="ATRASADA">Atrasada</option>
                <option value="CANCELADA">Cancelada</option>
              </select>
            </Field>
            <Field rotulo="Conceder dias de cortesia (+dias)" dica="Soma dias a partir de hoje ou do vencimento atual.">
              <input
                type="number"
                min={1}
                max={365}
                value={editDiasCortesia}
                onChange={(e) => setEditDiasCortesia(e.target.value)}
                placeholder="Ex.: 15"
              />
            </Field>
          </div>
          <Field
            rotulo="Override de usuários (limites_override)"
            dica="Deixe vazio para usar o padrão do plano, informe um número ou 'ilimitado'."
          >
            <input
              type="text"
              value={editMaxFunc}
              onChange={(e) => setEditMaxFunc(e.target.value)}
              placeholder="Vazio = padrão do plano, número (ex.: 8) ou ilimitado"
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundario" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
            <Button type="submit" carregando={salvando}>
              Salvar ajustes
            </Button>
          </div>
        </form>
      </Folha>

      <Folha
        aberto={cobrando !== null}
        titulo={cobrando ? `Link de cobrança — ${cobrando.empresa.nome_fantasia}` : 'Link de cobrança'}
        aoCancelar={() => setCobrando(null)}
      >
        <form onSubmit={gerarCobranca} className="space-y-4">
          <Field rotulo="Valor (R$) *">
            <input
              type="number"
              step="0.01"
              min="5"
              required
              value={cobValor}
              onChange={(e) => setCobValor(e.target.value)}
            />
          </Field>
          <Field rotulo="Descrição *">
            <input type="text" required value={cobDesc} onChange={(e) => setCobDesc(e.target.value)} />
          </Field>
          <Field rotulo="Meio de pagamento">
            <select value={cobForma} onChange={(e) => setCobForma(e.target.value as FormaCheckoutAssinatura)}>
              <option value="PIX">PIX</option>
              <option value="CARTAO">Cartão de crédito</option>
            </select>
          </Field>
          {cobUrl && (
            <div className="rounded-xl bg-brand/10 p-3 text-sm space-y-1">
              <p className="font-medium text-ink">Fatura gerada com sucesso:</p>
              <a href={cobUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand-ink underline break-all">
                {cobUrl}
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundario" onClick={() => setCobrando(null)}>
              Fechar
            </Button>
            <Button type="submit" carregando={gerandoLink}>
              Gerar link no Asaas
            </Button>
          </div>
        </form>
      </Folha>
    </div>
  );
}
