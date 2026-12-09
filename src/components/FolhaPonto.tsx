import { useEffect, useId, useState } from 'react';
import { AlertTriangle, CheckCircle2, MapPin, Navigation } from 'lucide-react';
import { api } from '../api/client';
import type { RegistroPonto } from '../types';
import { Folha } from './Folha';
import { Button } from './ui';
import { rotuloTipoPonto } from '../pages/equipe/auxiliares';

export const TIPOS_PONTO: { id: RegistroPonto['tipo']; rotulo: string }[] = [
  { id: 'ENTRADA', rotulo: 'Entrada' },
  { id: 'ALMOCO_SAIDA', rotulo: 'Saída para almoço' },
  { id: 'ALMOCO_RETORNO', rotulo: 'Volta do almoço' },
  { id: 'SAIDA', rotulo: 'Saída' },
];

export function SeletorTipoPonto({
  valor,
  aoMudar,
}: {
  valor: RegistroPonto['tipo'];
  aoMudar: (novo: RegistroPonto['tipo']) => void;
}) {
  const nomeGrupo = useId();
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium text-ink">Momento do registro</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {TIPOS_PONTO.map((op) => {
          const marcado = valor === op.id;
          return (
            <label
              key={op.id}
              className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                marcado ? 'bg-brand/15 text-ink' : 'bg-muted text-ink hover:bg-line'
              }`}
            >
              <input
                type="radio"
                name={nomeGrupo}
                value={op.id}
                checked={marcado}
                onChange={() => aoMudar(op.id)}
                className="h-4 w-4 shrink-0 accent-brand focus-visible:outline-none"
              />
              <span>{op.rotulo}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Folha de registro de ponto por GPS acessível a todos os cargos da oficina (sem expor salários ou RH).
 * Consulta o raio configurado apenas ao abrir.
 */
export function FolhaPonto({
  aberto,
  empresaId,
  nomeUsuario,
  tipoInicial = 'ENTRADA',
  aoFechar,
}: {
  aberto: boolean;
  empresaId: string;
  nomeUsuario: string;
  tipoInicial?: RegistroPonto['tipo'];
  aoFechar: () => void;
}) {
  const [tipo, setTipo] = useState<RegistroPonto['tipo']>(tipoInicial);
  const [raioMetros, setRaioMetros] = useState<number>(100);
  const [registrando, setRegistrando] = useState(false);
  const [feedback, setFeedback] = useState<{ sucesso: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (!aberto) {
      setRegistrando(false);
      setFeedback(null);
      return;
    }
    setTipo(tipoInicial);
    if (!empresaId) return;
    let ativo = true;
    api
      .obterRaioPonto(empresaId)
      .then((info) => {
        if (ativo && info.raioMetros > 0) setRaioMetros(info.raioMetros);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [aberto, empresaId, tipoInicial]);

  const baterPonto = () => {
    if (!empresaId || registrando) return;
    if (!navigator.geolocation) {
      setFeedback({
        sucesso: false,
        msg: 'Seu navegador não suporta geolocalização para registro de ponto.',
      });
      return;
    }

    setRegistrando(true);
    setFeedback(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const ponto = await api.registrarPonto(empresaId, {
            tipo,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
          const horaStr = ponto.hora.slice(0, 5);
          const distancia = Math.round(ponto.distancia_metros ?? 0);
          const rotulo = rotuloTipoPonto(ponto.tipo).toLowerCase();
          if (ponto.dentro_raio) {
            setFeedback({
              sucesso: true,
              msg: `Ponto (${rotulo}) registrado às ${horaStr}! Você está a ${distancia} m da oficina (dentro do raio permitido).`,
            });
          } else {
            setFeedback({
              sucesso: false,
              msg: `Ponto (${rotulo}) registrado às ${horaStr}, porém fora do raio de ${raioMetros} m (${distancia} m). Ficará sinalizado para conferência.`,
            });
          }
        } catch (e) {
          setFeedback({
            sucesso: false,
            msg: `Erro ao registrar o ponto: ${(e as Error).message || 'tente novamente.'}`,
          });
        } finally {
          setRegistrando(false);
        }
      },
      (err) => {
        setRegistrando(false);
        setFeedback({
          sucesso: false,
          msg: `Falha ao obter localização: ${err.message}. Ative a permissão de GPS no aparelho.`,
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <Folha
      aberto={aberto}
      titulo="Bater ponto"
      aoCancelar={() => {
        if (!registrando) aoFechar();
      }}
    >
      <div className="space-y-4">
        <p className="flex items-start gap-2.5 text-sm text-ink-muted">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
          <span>
            Olá, <strong className="font-medium text-ink">{nomeUsuario}</strong>. Escolha o momento do turno para registrar seu ponto com conferência de GPS (raio de{' '}
            <span className="font-medium tabular-nums text-ink">{raioMetros} m</span> da oficina).
          </span>
        </p>

        <SeletorTipoPonto valor={tipo} aoMudar={setTipo} />

        {feedback && (
          <p
            role={feedback.sucesso ? 'status' : 'alert'}
            className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
              feedback.sucesso ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'
            }`}
          >
            {feedback.sucesso ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.msg}</span>
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" disabled={registrando} onClick={aoFechar}>
            Fechar
          </Button>
          <Button icone={Navigation} carregando={registrando} onClick={baterPonto}>
            {registrando ? 'Verificando GPS…' : 'Confirmar batida de ponto'}
          </Button>
        </div>
      </div>
    </Folha>
  );
}
