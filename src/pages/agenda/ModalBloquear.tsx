import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { Folha } from '../../components/Folha';
import { Button, Field } from '../../components/ui';
import { CLASSE_CAMPO } from '../../components/ui/campo';
import { lerErro } from './erroAgenda';
import { diaSeguinte, isoBR } from './tempo';

type Modo = 'dia' | 'periodo' | 'faixa';
const MODOS: { id: Modo; rotulo: string }[] = [
  { id: 'dia', rotulo: 'Dia inteiro' },
  { id: 'periodo', rotulo: 'Vários dias' },
  { id: 'faixa', rotulo: 'Faixa de horas' },
];

/** Bloqueio: dia inteiro, período de dias (inclusive) ou faixa de horas de um dia, sempre com motivo. */
export function ModalBloquear({
  aberto,
  empresaId,
  diaInicial,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  empresaId: string;
  diaInicial: string;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [modo, setModo] = useState<Modo>('faixa');
  const [dia, setDia] = useState(diaInicial);
  const [ate, setAte] = useState(diaInicial);
  const [de, setDe] = useState('08:00');
  const [fimHora, setFimHora] = useState('10:00');
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setModo('faixa');
    setDia(diaInicial);
    setAte(diaInicial);
    setDe('08:00');
    setFimHora('10:00');
    setMotivo('');
    setErro(null);
  }, [aberto, diaInicial]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      const inicio = modo === 'faixa' ? isoBR(dia, de) : isoBR(dia, '00:00');
      const fim = modo === 'faixa' ? isoBR(dia, fimHora) : isoBR(diaSeguinte(modo === 'dia' ? dia : ate), '00:00');
      await api.criarEventoAgenda(empresaId, { tipo: 'BLOQUEIO', inicio, fim, motivo: motivo.trim() });
      aoSalvar();
    } catch (err) {
      setErro(lerErro(err).mensagem);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Folha aberto={aberto} titulo="Bloquear" aoCancelar={aoFechar} focoInicial="primeiro-campo" fecharNoFundo={false} bloquearFechar={salvando}>
      <form onSubmit={enviar} className="space-y-4">
        <div role="radiogroup" aria-label="O que bloquear" className="flex flex-wrap gap-2">
          {MODOS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={modo === m.id}
              onClick={() => setModo(m.id)}
              className={`inline-flex h-10 min-h-11 items-center rounded-lg px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink md:min-h-10 ${modo === m.id ? 'bg-brand text-on-brand' : 'bg-muted text-ink-muted hover:text-ink'}`}
            >
              {m.rotulo}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field rotulo={modo === 'periodo' ? 'De' : 'Dia'}>
            <input type="date" className={CLASSE_CAMPO} value={dia} onChange={(e) => setDia(e.target.value)} required />
          </Field>
          {modo === 'periodo' && (
            <Field rotulo="Até (inclusive)">
              <input type="date" className={CLASSE_CAMPO} value={ate} min={dia} onChange={(e) => setAte(e.target.value)} required />
            </Field>
          )}
        </div>
        {modo === 'faixa' && (
          <div className="grid grid-cols-2 gap-3">
            <Field rotulo="Das">
              <input type="time" step={1800} className={CLASSE_CAMPO} value={de} onChange={(e) => setDe(e.target.value)} required />
            </Field>
            <Field rotulo="Às">
              <input type="time" step={1800} className={CLASSE_CAMPO} value={fimHora} onChange={(e) => setFimHora(e.target.value)} required />
            </Field>
          </div>
        )}
        <Field rotulo="Motivo">
          <input className={CLASSE_CAMPO} value={motivo} onChange={(e) => setMotivo(e.target.value)} required maxLength={300} autoComplete="off" />
        </Field>
        {erro && (
          <p role="alert" className="text-sm text-danger">
            {erro}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="submit" carregando={salvando}>
            Bloquear
          </Button>
        </div>
      </form>
    </Folha>
  );
}
