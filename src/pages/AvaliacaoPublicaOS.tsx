import React, { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { api, ApiError } from '../api/client';
import { AlertTriangle, CheckCircle2, Clock, Star } from 'lucide-react';
import { Button, Field, Logo, Panel } from '../components/ui';

interface AvaliacaoPublicaOSProps {
  /** Token assinado do link (`?modo=avaliar&token=...`): o servidor deriva cliente, veículo, mecânico e validade. */
  token: string;
}

const NOTAS = [1, 2, 3, 4, 5];

const TEXTO_DA_NOTA: Record<number, string> = {
  5: 'Excelente',
  4: 'Muito bom',
  3: 'Regular',
  2: 'Abaixo do esperado',
  1: 'Insatisfeito',
};

const CLASSE_CAMPO_TEXTO =
  'w-full resize-none rounded-lg border border-line-strong bg-sunken p-3 text-sm text-ink placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';

function Casca({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-canvas px-4 py-8 text-ink sm:justify-center">
      <Logo tamanho={32} className="mb-6" />
      <Panel espaco="lg" className="w-full max-w-md">
        {children}
      </Panel>
    </main>
  );
}

type Link =
  | { estado: 'carregando' }
  | { estado: 'ok'; cliente: string; veiculo: string; mecanico: string | null }
  | { estado: 'ja-avaliada' }
  | { estado: 'expirada' }
  | { estado: 'erro'; msg: string; podeRepetir: boolean };

const erroDoCliente = (e: unknown): ApiError | null =>
  e instanceof ApiError && e.status >= 400 && e.status < 500 ? e : null;

function GrupoEstrelas({
  titulo,
  valor,
  aoMudar,
}: {
  titulo: string;
  valor: number;
  aoMudar: (n: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const aoTeclar = (e: KeyboardEvent<HTMLButtonElement>, estrela: number) => {
    let alvo = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') alvo = estrela === 5 ? 1 : estrela + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') alvo = estrela === 1 ? 5 : estrela - 1;
    else if (e.key === 'Home') alvo = 1;
    else if (e.key === 'End') alvo = 5;
    if (!alvo) return;
    e.preventDefault();
    aoMudar(alvo);
    refs.current[alvo - 1]?.focus();
  };

  return (
    <div className="space-y-1.5 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-ink uppercase">{titulo}</span>
        <span className="text-xs font-medium text-ink-muted">{TEXTO_DA_NOTA[valor]}</span>
      </div>
      <div role="radiogroup" aria-label={`Nota para ${titulo}`} className="flex items-center justify-center gap-1">
        {NOTAS.map((estrela) => {
          const cheia = estrela <= (hover || valor);
          return (
            <button
              key={estrela}
              ref={(el) => {
                refs.current[estrela - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={valor === estrela}
              aria-label={`${titulo}: ${estrela === 1 ? '1 estrela' : `${estrela} estrelas`}`}
              tabIndex={valor === estrela ? 0 : -1}
              onMouseEnter={() => setHover(estrela)}
              onMouseLeave={() => setHover(0)}
              onClick={() => aoMudar(estrela)}
              onKeyDown={(e) => aoTeclar(e, estrela)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-110 motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Star
                aria-hidden="true"
                className={`h-7 w-7 ${cheia ? 'fill-brand text-brand-ink' : 'text-ink-muted'}`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AvaliacaoPublicaOS({ token }: AvaliacaoPublicaOSProps) {
  const [notaServico, setNotaServico] = useState<number>(5);
  const [notaAtendimento, setNotaAtendimento] = useState<number>(5);
  const [notaPrazo, setNotaPrazo] = useState<number>(5);
  const [comentario, setComentario] = useState('');
  const [link, setLink] = useState<Link>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const tituloObrigado = useRef<HTMLHeadingElement>(null);
  const tituloEstado = useRef<HTMLHeadingElement>(null);
  const alertaEnvio = useRef<HTMLParagraphElement>(null);

  const precisaJustificativa = notaServico <= 2 || notaAtendimento <= 2 || notaPrazo <= 2;

  useEffect(() => {
    if (enviado) tituloObrigado.current?.focus();
  }, [enviado]);

  useEffect(() => {
    if (link.estado === 'ja-avaliada' || link.estado === 'expirada' || link.estado === 'erro') {
      tituloEstado.current?.focus();
    }
  }, [link.estado]);

  useEffect(() => {
    if (erroEnvio) alertaEnvio.current?.focus();
  }, [erroEnvio]);

  useEffect(() => {
    let ativo = true;
    setLink({ estado: 'carregando' });
    api
      .obterAvaliacaoPublica(token)
      .then((info) => {
        if (!ativo) return;
        if (info.ja_avaliada) {
          setLink({ estado: 'ja-avaliada' });
        } else if (info.expirada) {
          setLink({ estado: 'expirada' });
        } else {
          setLink({
            estado: 'ok',
            cliente: info.cliente_nome || '',
            veiculo: [info.veiculo_modelo, info.veiculo_placa].filter(Boolean).join(' · '),
            mecanico: info.mecanico_nome || null,
          });
        }
      })
      .catch((e: unknown) => {
        if (!ativo) return;
        const doLink = erroDoCliente(e);
        setLink({
          estado: 'erro',
          msg: doLink ? doLink.message : 'Não foi possível abrir esta avaliação agora. Tente de novo em instantes.',
          podeRepetir: !doLink,
        });
      });
    return () => {
      ativo = false;
    };
  }, [token, tentativa]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroEnvio(null);

    if (precisaJustificativa && !comentario.trim()) {
      setErroEnvio('Como alguma categoria recebeu nota 1 ou 2, conte brevemente o motivo para podermos melhorar.');
      return;
    }

    setEnviando(true);
    try {
      await api.salvarAvaliacaoOS({
        token,
        nota_servico: notaServico,
        nota_atendimento: notaAtendimento,
        nota_prazo: notaPrazo,
        comentario: comentario.trim() || null,
      });
      setEnviado(true);
    } catch (e) {
      const doCliente = erroDoCliente(e);
      if (doCliente?.status === 409) setLink({ estado: 'ja-avaliada' });
      else if (doCliente?.status === 410) setLink({ estado: 'expirada' });
      else if (doCliente) setErroEnvio(doCliente.message);
      else setErroEnvio('Não foi possível enviar sua avaliação agora. Tente novamente em instantes.');
    } finally {
      setEnviando(false);
    }
  };

  if (enviado) {
    return (
      <Casca>
        <div className="space-y-3 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden="true" />
          <h1 ref={tituloObrigado} tabIndex={-1} className="text-[1.375rem] font-semibold text-ink focus:outline-none text-balance">
            Obrigado pela sua avaliação
          </h1>
          <p className="text-sm text-ink-muted text-pretty">
            Ela já chegou à oficina e ajuda a melhorar o atendimento e a reconhecer o trabalho dos mecânicos. Pode fechar esta página.
          </p>
        </div>
      </Casca>
    );
  }

  if (link.estado === 'carregando') {
    return (
      <Casca>
        <p role="status" className="text-center text-sm text-ink-muted">
          Abrindo sua avaliação…
        </p>
      </Casca>
    );
  }

  if (link.estado === 'ja-avaliada' || link.estado === 'expirada' || link.estado === 'erro') {
    const jaAvaliada = link.estado === 'ja-avaliada';
    const expirada = link.estado === 'expirada';
    return (
      <Casca>
        <div className="space-y-3 text-center">
          {jaAvaliada ? (
            <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden="true" />
          ) : expirada ? (
            <Clock className="mx-auto h-10 w-10 text-warning" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
          )}
          <h1 ref={tituloEstado} tabIndex={-1} className="text-[1.375rem] font-semibold text-ink focus:outline-none text-balance">
            {jaAvaliada
              ? 'Este serviço já foi avaliado'
              : expirada
                ? 'Prazo de avaliação encerrado'
                : 'Não foi possível abrir a avaliação'}
          </h1>
          <p role={jaAvaliada ? undefined : 'alert'} className="text-sm text-ink-muted text-pretty">
            {link.estado === 'erro'
              ? link.msg
              : expirada
                ? 'Este link ficou disponível por 7 dias e já expirou. Se quiser enviar um retorno, fale diretamente com a oficina.'
                : 'Obrigado! A oficina já recebeu a sua avaliação. Pode fechar esta página.'}
          </p>
          {link.estado === 'erro' && link.podeRepetir && (
            <Button variante="secundario" onClick={() => setTentativa((n) => n + 1)}>
              Tentar de novo
            </Button>
          )}
        </div>
      </Casca>
    );
  }

  return (
    <Casca>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1 text-center">
          <h1 className="text-[1.375rem] font-semibold text-ink text-balance">
            {link.cliente ? `${link.cliente}, como foi o serviço?` : 'Como foi o serviço no seu carro?'}
          </h1>
          {link.veiculo && <p className="text-sm font-medium text-ink">{link.veiculo}</p>}
          {link.mecanico && (
            <p className="text-xs text-ink-muted">Mecânico responsável: {link.mecanico}</p>
          )}
        </div>

        <div className="space-y-3">
          <GrupoEstrelas titulo="Serviço" valor={notaServico} aoMudar={setNotaServico} />
          <GrupoEstrelas titulo="Atendimento" valor={notaAtendimento} aoMudar={setNotaAtendimento} />
          <GrupoEstrelas titulo="Prazo de entrega" valor={notaPrazo} aoMudar={setNotaPrazo} />
        </div>

        <div className="space-y-3">
          <Field
            rotulo={precisaJustificativa ? 'O que podemos melhorar? *' : 'Comentário (opcional)'}
            dica={
              precisaJustificativa
                ? 'Como alguma nota foi 1 ou 2, conte rapidamente o que aconteceu.'
                : undefined
            }
          >
            <textarea
              rows={3}
              required={precisaJustificativa}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder={
                precisaJustificativa
                  ? 'Descreva o que não saiu como esperado…'
                  : 'Conte como foi o atendimento, a agilidade ou o diagnóstico do carro…'
              }
              className={CLASSE_CAMPO_TEXTO}
            />
          </Field>
        </div>

        <div className="space-y-3">
          {erroEnvio && (
            <p ref={alertaEnvio} tabIndex={-1} role="alert" className="flex items-start gap-2 text-sm font-medium text-danger focus:outline-none">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{erroEnvio}</span>
            </p>
          )}
          <Button type="submit" carregando={enviando} className="w-full">
            {enviando ? 'Enviando…' : erroEnvio ? 'Tentar novamente' : 'Enviar avaliação'}
          </Button>
        </div>
      </form>
    </Casca>
  );
}
