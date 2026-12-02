import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, FileSearch, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { hojeLocalISO } from '../lib/data';
import type { LogAuditoria, StatusOS } from '../types';
import { Folha } from './Folha';
import { Badge, Button, CLASSE_CAMPO, Field, Skeleton, STATUS_OS } from './ui';

const ROTULO_TABELA: Record<string, string> = {
  ordens_servico: 'Ordens de serviço',
  os_itens: 'Itens da OS',
  estoque: 'Estoque de peças',
  transacoes_financeiras: 'Caixa & financeiro',
  usuarios: 'Equipe & colaboradores',
  clientes: 'Clientes',
  veiculos: 'Veículos',
  configuracoes_empresa: 'Dados da oficina',
  empresas: 'Dados da oficina',
};

const ROTULO_OPERACAO: Record<string, { rotulo: string; classe: string }> = {
  INSERT: { rotulo: 'Criação', classe: 'bg-success/15 text-success' },
  UPDATE: { rotulo: 'Edição', classe: 'bg-info/15 text-info' },
  DELETE: { rotulo: 'Exclusão', classe: 'bg-danger/15 text-danger' },
};

const TABELAS_FILTRO = [
  { id: '', rotulo: 'Todos os módulos' },
  { id: 'ordens_servico', rotulo: 'Ordens de serviço' },
  { id: 'os_itens', rotulo: 'Itens da OS' },
  { id: 'estoque', rotulo: 'Estoque de peças' },
  { id: 'transacoes_financeiras', rotulo: 'Caixa & financeiro' },
  { id: 'usuarios', rotulo: 'Equipe & colaboradores' },
  { id: 'clientes', rotulo: 'Clientes' },
  { id: 'veiculos', rotulo: 'Veículos' },
];

const formatarDataHoraLog = (iso: string) => {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
};

function resumirRegistro(log: LogAuditoria): string {
  const alvo = (log.dados_depois || log.dados_antes || {}) as Record<string, unknown>;
  const partes: string[] = [];

  if (typeof alvo.nome_item === 'string' && alvo.nome_item) partes.push(alvo.nome_item);
  else if (typeof alvo.nome === 'string' && alvo.nome) partes.push(alvo.nome);
  else if (typeof alvo.descricao === 'string' && alvo.descricao) partes.push(alvo.descricao);
  else if (typeof alvo.placa === 'string' && alvo.placa) partes.push(`Placa ${alvo.placa}`);
  else if (typeof alvo.nome_fantasia === 'string' && alvo.nome_fantasia) partes.push(alvo.nome_fantasia);

  if (typeof alvo.status === 'string' && alvo.status) {
    const statusHumano = STATUS_OS[alvo.status as StatusOS]?.rotulo ?? alvo.status.toLowerCase();
    partes.push(`Etapa: ${statusHumano}`);
  }

  if (typeof alvo.motivo_exclusao === 'string' && alvo.motivo_exclusao.trim()) {
    partes.push(`Motivo: "${alvo.motivo_exclusao.trim()}"`);
  }

  if (partes.length === 0) {
    return `Registro #${String(log.registro_id || '').slice(0, 8).toUpperCase()}`;
  }
  return partes.join(' · ');
}

export function FolhaAuditoria({
  aberto,
  empresaId,
  aoFechar,
}: {
  aberto: boolean;
  empresaId: string;
  aoFechar: () => void;
}) {
  const [logs, setLogs] = useState<LogAuditoria[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tabela, setTabela] = useState('');
  const [operacao, setOperacao] = useState('');

  const carregar = useCallback(async () => {
    if (!aberto || !empresaId) return;
    setCarregando(true);
    setErro(null);
    try {
      const dados = await api.listarLogsAuditoria(empresaId, {
        tabela: tabela || undefined,
        operacao: operacao || undefined,
        limit: 100,
      });
      setLogs(dados);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível carregar os registros de auditoria.');
    } finally {
      setCarregando(false);
    }
  }, [aberto, empresaId, tabela, operacao]);

  useEffect(() => {
    if (aberto) void carregar();
  }, [aberto, carregar]);

  const exportarTxt = async () => {
    if (!empresaId || exportando) return;
    setExportando(true);
    setErro(null);
    try {
      const texto = await api.exportarLogsAuditoriaTexto(empresaId);
      const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `auditoria_mecanify_${hojeLocalISO()}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível exportar o relatório.');
    } finally {
      setExportando(false);
    }
  };

  return (
    <Folha aberto={aberto} titulo="Auditoria do sistema" tamanho="lg" aoCancelar={aoFechar}>
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">
          Histórico de criações, edições e exclusões registradas na oficina para conferência da gestão.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field rotulo="Módulo">
            <select
              value={tabela}
              onChange={(e) => setTabela(e.target.value)}
              className={CLASSE_CAMPO}
            >
              {TABELAS_FILTRO.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.rotulo}
                </option>
              ))}
            </select>
          </Field>
          <Field rotulo="Tipo de ação">
            <select
              value={operacao}
              onChange={(e) => setOperacao(e.target.value)}
              className={CLASSE_CAMPO}
            >
              <option value="">Todas as ações</option>
              <option value="INSERT">Criação</option>
              <option value="UPDATE">Edição</option>
              <option value="DELETE">Exclusão</option>
            </select>
          </Field>
        </div>

        {erro && (
          <p role="alert" className="flex items-center gap-2 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{erro}</span>
          </p>
        )}

        {carregando ? (
          <div className="rounded-xl bg-muted p-4">
            <Skeleton linhas={4} />
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl bg-muted py-8 text-center">
            <FileSearch className="h-8 w-8 text-ink-subtle" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-sm font-medium text-ink">Nenhum registro encontrado neste filtro.</p>
          </div>
        ) : (
          <ul
            aria-label="Registros de auditoria"
            className="max-h-96 divide-y divide-line overflow-y-auto rounded-xl bg-muted px-4"
          >
            {logs.map((log) => {
              const op = ROTULO_OPERACAO[log.operacao] || {
                rotulo: 'Registro',
                classe: 'bg-line text-ink',
              };
              const modulo = ROTULO_TABELA[log.tabela] || 'Sistema';
              return (
                <li key={log.id} className="space-y-1 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${op.classe}`}>
                        {op.rotulo}
                      </span>
                      <Badge>{modulo}</Badge>
                    </div>
                    <span className="text-xs tabular-nums text-ink-muted">
                      {formatarDataHoraLog(log.criado_em)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-ink">{resumirRegistro(log)}</p>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variante="fantasma"
              tamanho="sm"
              icone={RefreshCw}
              onClick={carregar}
              disabled={carregando}
            >
              Atualizar
            </Button>
            <Button
              variante="secundario"
              tamanho="sm"
              icone={Download}
              carregando={exportando}
              onClick={exportarTxt}
            >
              Exportar
            </Button>
          </div>
          <Button variante="secundario" onClick={aoFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </Folha>
  );
}
