import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { Folha } from '../../components/Folha';
import { Button, Field } from '../../components/ui';
import { CLASSE_CAMPO } from '../../components/ui/campo';
import type { EventoAgenda, TipoAtendimento, Usuario } from '../../types';
import { lerErro } from './erroAgenda';
import { diaBR, horaBR, isoBR, maisMinutos } from './tempo';
import { instanteBR } from './datas';

/** Agendar (chegada) ou remarcar. Com `evento`, abre preenchido e grava por PUT mantendo a duração; sem ele, cria. */
export function ModalAgendar({
  aberto,
  empresaId,
  tipos,
  evento,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  empresaId: string;
  tipos: TipoAtendimento[];
  evento?: EventoAgenda | null;
  /** Horário vazio clicado na grade. */
  inicial?: { dia: string; hora: string; fim?: string } | null;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const ativos = tipos.filter((t) => t.ativo);
  const [nome, setNome] = useState('');
  const [carro, setCarro] = useState('');
  const [problema, setProblema] = useState('');
  const [dia, setDia] = useState('');
  const [hora, setHora] = useState('08:00');
  // faixa arrastada na grade: vira a duração do agendamento até a pessoa escolher outro tipo
  const [duracaoFaixa, setDuracaoFaixa] = useState<number | null>(null);
  const [tipoId, setTipoId] = useState('');
  const [telefone, setTelefone] = useState('');
  const [placa, setPlaca] = useState('');
  const [mecanicoId, setMecanicoId] = useState('');
  const [mecanicos, setMecanicos] = useState<Usuario[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setErro(null);
    setAviso(null);
    setNome(evento?.cliente_nome ?? '');
    setCarro(evento?.carro ?? '');
    setProblema(evento?.problema ?? '');
    setDia(evento ? diaBR(evento.inicio) : inicial?.dia ?? '');
    setHora(evento ? horaBR(evento.inicio) : inicial?.hora ?? '08:00');
    setDuracaoFaixa(!evento && inicial?.fim ? minutosEntre(inicial.hora, inicial.fim) : null);
    setTipoId(evento?.tipo_atendimento_id ?? ativos[0]?.id ?? '');
    setTelefone(evento?.telefone ?? '');
    setPlaca(evento?.placa ?? '');
    setMecanicoId(evento?.mecanico_id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, evento, inicial]);

  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    api
      .getUsuarios(empresaId)
      .then((u) => vivo && setMecanicos(u.filter((x) => x.cargo === 'MECANICO' && x.ativo)))
      .catch(() => vivo && setMecanicos([]));
    return () => {
      vivo = false;
    };
  }, [aberto, empresaId]);

  const enviar = async (forcar: boolean) => {
    setSalvando(true);
    setErro(null);
    try {
      const inicio = isoBR(dia, hora);
      const duracao = evento ? Math.round((instanteBR(evento.fim) - instanteBR(evento.inicio)) / 60_000) : (duracaoFaixa ?? ativos.find((t) => t.id === tipoId)?.duracao_min ?? 60);
      const fim = maisMinutos(inicio, duracao);
      const campos = {
        cliente_nome: nome.trim(),
        carro: carro.trim(),
        problema: problema.trim(),
        telefone: telefone.trim() || (evento ? null : undefined),
        placa: placa.trim() || (evento ? null : undefined),
        mecanico_id: mecanicoId || (evento ? null : undefined),
        tipo_atendimento_id: tipoId || (evento ? null : undefined),
      };
      if (evento) await api.atualizarEventoAgenda(empresaId, evento.id, { ...campos, inicio, fim, forcar });
      else await api.criarEventoAgenda(empresaId, { tipo: 'CHEGADA', inicio, fim, ...campos, forcar } as Parameters<typeof api.criarEventoAgenda>[1]);
      aoSalvar();
    } catch (e) {
      const { conflito, mensagem } = lerErro(e);
      if (conflito) setAviso(mensagem);
      else setErro(mensagem);
    } finally {
      setSalvando(false);
    }
  };

  const submeter = (e: FormEvent) => {
    e.preventDefault();
    void enviar(false);
  };

  return (
    <Folha aberto={aberto} titulo={evento ? 'Remarcar' : 'Agendar'} aoCancelar={aoFechar} focoInicial="primeiro-campo" fecharNoFundo={false} bloquearFechar={salvando}>
      <form onSubmit={submeter} className="space-y-4">
        <Field rotulo="Nome">
          <input className={CLASSE_CAMPO} value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={120} autoComplete="off" />
        </Field>
        <Field rotulo="Carro">
          <input className={CLASSE_CAMPO} value={carro} onChange={(e) => setCarro(e.target.value)} required maxLength={120} autoComplete="off" />
        </Field>
        <Field rotulo="Problema">
          <input className={CLASSE_CAMPO} value={problema} onChange={(e) => setProblema(e.target.value)} required maxLength={500} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field rotulo="Dia">
            <input type="date" className={CLASSE_CAMPO} value={dia} onChange={(e) => setDia(e.target.value)} required />
          </Field>
          <Field rotulo="Hora">
            <input type="time" step={1800} className={CLASSE_CAMPO} value={hora} onChange={(e) => setHora(e.target.value)} required />
          </Field>
        </div>
        {duracaoFaixa != null && !evento && (
          <p className="text-sm text-ink-muted" data-testid="faixa-escolhida">
            Faixa escolhida: {hora}–{maisHoraCurta(hora, duracaoFaixa)} ({duracaoFaixa} min)
          </p>
        )}
        {ativos.length > 0 && !evento && (
          <Field rotulo="Tipo">
            <select className={CLASSE_CAMPO} value={tipoId} onChange={(e) => (setTipoId(e.target.value), setDuracaoFaixa(null))}>
              {ativos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome} · {t.duracao_min} min
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field rotulo="WhatsApp (opcional)">
            <input type="tel" inputMode="tel" className={CLASSE_CAMPO} value={telefone} onChange={(e) => setTelefone(e.target.value)} maxLength={30} autoComplete="off" />
          </Field>
          <Field rotulo="Placa (opcional)">
            <input className={`${CLASSE_CAMPO} uppercase`} value={placa} onChange={(e) => setPlaca(e.target.value)} maxLength={8} autoComplete="off" />
          </Field>
        </div>
        {mecanicos.length > 0 && (
          <Field rotulo="Mecânico (opcional)">
            <select className={CLASSE_CAMPO} value={mecanicoId} onChange={(e) => setMecanicoId(e.target.value)}>
              <option value="">Sem mecânico definido</option>
              {mecanicos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </Field>
        )}
        {aviso && (
          <p role="alert" className="rounded-lg bg-warning/15 px-3 py-2 text-sm text-ink">
            {aviso}
          </p>
        )}
        {erro && (
          <p role="alert" className="text-sm text-danger">
            {erro}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Button>
          {aviso ? (
            <Button variante="primario" carregando={salvando} onClick={() => void enviar(true)}>
              Agendar mesmo assim
            </Button>
          ) : (
            <Button type="submit" carregando={salvando}>
              {evento ? 'Remarcar' : 'Agendar'}
            </Button>
          )}
        </div>
      </form>
    </Folha>
  );
}

const minutosEntre = (de: string, ate: string) => {
  const [h1, m1] = de.split(':').map(Number);
  const [h2, m2] = ate.split(':').map(Number);
  return h2 * 60 + m2 - (h1 * 60 + m1);
};
const maisHoraCurta = (hora: string, min: number) => {
  const [h, m] = hora.split(':').map(Number);
  const t = h * 60 + m + min;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
