import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Folha } from '../../components/Folha';
import { Button } from '../../components/ui';
import { linkWhatsApp } from '../../lib/format';
import type { EventoAgenda, EventoAgendaUpdateInput } from '../../types';
import { instanteBR } from './datas';
import { lerErro } from './erroAgenda';
import { encerrado, rotuloCurto } from './grade';
import { diaBR, horaBR, isoBR, maisMinutos } from './tempo';

const TITULOS = { CHEGADA: 'Agendamento', RESERVA: 'Reserva de vaga', BLOQUEIO: 'Bloqueio', ABERTURA: 'Abertura extra' } as const;
const STATUS = { CONFIRMADO: 'Confirmado', CHEGOU: 'Chegou', CANCELADO: 'Cancelado', NAO_COMPARECEU: 'Não compareceu', REVOGADO: 'Revogado' } as const;

/** Folha aberta ao clicar num cartão: resumo e as ações do tipo (chegou/remarcar/não compareceu/cancelar; estender/encurtar/liberar). */
export function AcoesEvento({
  evento,
  empresaId,
  oficinaNome,
  hoje,
  aoFechar,
  aoMudou,
  aoRemarcar,
  aoChegou,
  aoAbrirOS,
}: {
  evento: EventoAgenda | null;
  empresaId: string;
  oficinaNome?: string;
  /** `AAAA-MM-DD` de hoje em Brasília. */
  hoje: string;
  aoFechar: () => void;
  /** Gravou uma mudança: a agenda recarrega. */
  aoMudou: () => void;
  aoRemarcar: (e: EventoAgenda) => void;
  aoChegou: (e: EventoAgenda) => void;
  aoAbrirOS: (osId: string) => void;
}) {
  const [executando, setExecutando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState<{ aviso: string; dados: EventoAgendaUpdateInput } | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [revogando, setRevogando] = useState(false);

  useEffect(() => {
    setErro(null);
    setPendente(null);
    setCancelando(false);
    setRevogando(false);
  }, [evento]);

  const executar = async (dados: EventoAgendaUpdateInput): Promise<boolean> => {
    if (!evento) return false;
    setExecutando(true);
    setErro(null);
    try {
      await api.atualizarEventoAgenda(empresaId, evento.id, dados);
      aoMudou();
      return true;
    } catch (e) {
      const { conflito, mensagem } = lerErro(e);
      if (conflito) setPendente({ aviso: mensagem, dados });
      else setErro(mensagem);
      return false;
    } finally {
      setExecutando(false);
    }
  };

  // Revogar: a vaga volta na hora e a recepção avisa o cliente pelo WhatsApp (abre a conversa com o texto pronto).
  const revogar = async () => {
    if (!evento || !(await executar({ status: 'REVOGADO' }))) return;
    const quando = `dia ${diaBR(evento.inicio).slice(8, 10)}/${diaBR(evento.inicio).slice(5, 7)} às ${horaBR(evento.inicio)}`;
    const texto = `Olá ${evento.cliente_nome ?? ''}, aqui é da ${oficinaNome ?? 'oficina'}. Não vamos conseguir te atender ${quando}. Podemos combinar outro horário?`;
    if (evento.telefone) window.open(linkWhatsApp(evento.telefone, texto), '_blank', 'noopener,noreferrer');
  };

  const e = evento;
  const ativa = !!e && !encerrado(e);
  const titulo = e ? e.motivo && (e.tipo === 'BLOQUEIO' || e.tipo === 'ABERTURA') ? `${TITULOS[e.tipo]}: ${e.motivo}` : TITULOS[e.tipo] : '';
  const novoFimEncurtar = isoBR(hoje, '18:00');
  const podeEncurtar = !!e && instanteBR(e.fim) > instanteBR(novoFimEncurtar) && instanteBR(novoFimEncurtar) > Date.now() && instanteBR(novoFimEncurtar) > instanteBR(e.inicio);

  return (
    <Folha aberto={!!e} titulo={titulo} aoCancelar={aoFechar} bloquearFechar={executando}>
      {e && (
        <div className="space-y-4">
          <dl className="space-y-1 text-sm">
            <div className="flex gap-2">
              <dt className="text-ink-muted">Quando</dt>
              <dd className="text-ink">
                {rotuloCurto(diaBR(e.inicio))}, {horaBR(e.inicio)} até {diaBR(e.fim) === diaBR(e.inicio) ? '' : `${rotuloCurto(diaBR(e.fim))}, `}
                {horaBR(e.fim)}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-muted">Situação</dt>
              <dd className="text-ink">{STATUS[e.status]}</dd>
            </div>
            {e.cliente_nome && (
              <div className="flex gap-2">
                <dt className="text-ink-muted">Cliente</dt>
                <dd className="text-ink">{e.cliente_nome}</dd>
              </div>
            )}
            {e.origem === 'LINK_PUBLICO' && (
              <div className="flex gap-2">
                <dt className="text-ink-muted">Origem</dt>
                <dd className="text-ink">Link de agendamento</dd>
              </div>
            )}
            {e.carro && (
              <div className="flex gap-2">
                <dt className="text-ink-muted">Carro</dt>
                <dd className="text-ink">
                  {e.carro}
                  {e.placa ? ` · ${e.placa}` : ''}
                </dd>
              </div>
            )}
            {e.problema && (
              <div className="flex gap-2">
                <dt className="text-ink-muted">Problema</dt>
                <dd className="text-ink">{e.problema}</dd>
              </div>
            )}
            {e.os_numero != null && (
              <div className="flex gap-2">
                <dt className="text-ink-muted">OS</dt>
                <dd className="text-ink">#{e.os_numero}</dd>
              </div>
            )}
          </dl>

          {pendente && (
            <p role="alert" className="rounded-lg bg-warning/15 px-3 py-2 text-sm text-ink">
              {pendente.aviso}
            </p>
          )}
          {erro && (
            <p role="alert" className="text-sm text-danger">
              {erro}
            </p>
          )}

          <div className="flex flex-col gap-2">
            {pendente && (
              <Button carregando={executando} onClick={() => void executar({ ...pendente.dados, forcar: true })}>
                Confirmar mesmo assim
              </Button>
            )}
            {e.os_id && (
              <Button variante="secundario" onClick={() => aoAbrirOS(e.os_id!)}>
                Abrir a OS
              </Button>
            )}
            {ativa && e.tipo === 'CHEGADA' && e.status === 'CONFIRMADO' && (
              <>
                <Button onClick={() => aoChegou(e)}>Chegou → Abrir OS</Button>
                <Button variante="secundario" onClick={() => aoRemarcar(e)}>
                  Remarcar
                </Button>
                <Button variante="secundario" disabled={executando} onClick={() => void executar({ status: 'NAO_COMPARECEU' })}>
                  Não compareceu
                </Button>
                {e.origem === 'LINK_PUBLICO' &&
                  (revogando ? (
                    <Button variante="perigo" carregando={executando} onClick={() => void revogar()}>
                      Confirmar: liberar a vaga{e.telefone ? ' e avisar no WhatsApp' : ''}
                    </Button>
                  ) : (
                    <Button variante="secundario" onClick={() => setRevogando(true)}>
                      Revogar agendamento
                    </Button>
                  ))}
              </>
            )}
            {ativa && e.tipo === 'RESERVA' && (
              <>
                <Button variante="secundario" disabled={executando} onClick={() => void executar({ fim: maisMinutos(e.fim, 24 * 60) })}>
                  Estender +1 dia
                </Button>
                {podeEncurtar && (
                  <Button variante="secundario" disabled={executando} onClick={() => void executar({ fim: novoFimEncurtar })}>
                    Encurtar para hoje 18:00
                  </Button>
                )}
                <Button disabled={executando} onClick={() => void executar({ liberar_agora: true })}>
                  Liberar agora
                </Button>
              </>
            )}
            {ativa &&
              (cancelando ? (
                <Button variante="perigo" disabled={executando} onClick={() => void executar({ status: 'CANCELADO' })}>
                  {e.tipo === 'BLOQUEIO' || e.tipo === 'ABERTURA' ? 'Confirmar remoção' : 'Confirmar cancelamento'}
                </Button>
              ) : (
                (e.tipo === 'CHEGADA' || e.tipo === 'BLOQUEIO' || e.tipo === 'ABERTURA') && (
                  <Button variante="fantasma" onClick={() => setCancelando(true)}>
                    {e.tipo === 'CHEGADA' ? 'Cancelar agendamento' : 'Remover'}
                  </Button>
                )
              ))}
            <Button variante="fantasma" onClick={aoFechar} disabled={executando}>
              Fechar
            </Button>
          </div>
        </div>
      )}
    </Folha>
  );
}
