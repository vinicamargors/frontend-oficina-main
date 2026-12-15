import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { Folha } from '../../components/Folha';
import { Button, Field } from '../../components/ui';
import { CLASSE_CAMPO } from '../../components/ui/campo';
import type { ChegouAgendaInput, ChegouAgendaResposta, EventoAgenda } from '../../types';
import { lerErro } from './erroAgenda';

const OPCOES: { valor: NonNullable<ChegouAgendaInput['ocupar_vaga']>; rotulo: string }[] = [
  { valor: 'FIM_DO_DIA', rotulo: 'Até o fim do dia' },
  { valor: 'MAIS_1_DIA', rotulo: '+1 dia' },
  { valor: 'NAO', rotulo: 'Não' },
];

/** Chegou → Abrir OS: pede WhatsApp e placa (obrigatórios) e se o carro vai ocupar vaga. */
export function ModalChegou({
  aberto,
  empresaId,
  evento,
  aoFechar,
  aoAbrirOS,
}: {
  aberto: boolean;
  empresaId: string;
  evento: EventoAgenda | null;
  aoFechar: () => void;
  /** Chamado com a OS aberta; a agenda recarrega e navega. */
  aoAbrirOS: (r: ChegouAgendaResposta) => void;
}) {
  const [telefone, setTelefone] = useState('');
  const [placa, setPlaca] = useState('');
  const [ocupar, setOcupar] = useState<NonNullable<ChegouAgendaInput['ocupar_vaga']>>('FIM_DO_DIA');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ChegouAgendaResposta | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setTelefone(evento?.telefone ?? '');
    setPlaca(evento?.placa ?? '');
    setOcupar('FIM_DO_DIA');
    setErro(null);
    setResultado(null);
  }, [aberto, evento]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!evento) return;
    setSalvando(true);
    setErro(null);
    try {
      const r = await api.chegouAgenda(empresaId, evento.id, { telefone: telefone.trim(), placa: placa.trim(), ocupar_vaga: ocupar });
      // Aviso (placa de outro dono) ou orçamento reaproveitado: mostra antes de seguir para a OS.
      if (r.aviso || r.reaproveitada) setResultado(r);
      else aoAbrirOS(r);
    } catch (err) {
      setErro(lerErro(err).mensagem);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Folha aberto={aberto} titulo={resultado ? `OS #${resultado.numero}` : 'Chegou: abrir OS'} aoCancelar={resultado ? () => aoAbrirOS(resultado) : aoFechar} focoInicial="primeiro-campo" fecharNoFundo={false} bloquearFechar={salvando}>
      {resultado ? (
        <div className="space-y-4">
          {resultado.reaproveitada && <p className="text-sm text-ink">Já existia o orçamento #{resultado.numero} deste carro; a chegada foi vinculada a ele.</p>}
          {resultado.aviso && <p className="rounded-lg bg-warning/15 px-3 py-2 text-sm text-ink">{resultado.aviso}</p>}
          <div className="flex justify-end">
            <Button onClick={() => aoAbrirOS(resultado)}>Abrir a OS</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <p className="text-sm text-ink-muted text-pretty">{evento?.cliente_nome} · {evento?.carro}</p>
          <Field rotulo="WhatsApp">
            <input type="tel" inputMode="tel" className={CLASSE_CAMPO} value={telefone} onChange={(e) => setTelefone(e.target.value)} required minLength={10} maxLength={30} autoComplete="off" />
          </Field>
          <Field rotulo="Placa">
            <input className={`${CLASSE_CAMPO} uppercase`} value={placa} onChange={(e) => setPlaca(e.target.value)} required minLength={7} maxLength={8} autoComplete="off" />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-ink">Vai ocupar vaga?</legend>
            <div role="radiogroup" aria-label="Vai ocupar vaga?" className="flex flex-wrap gap-2">
              {OPCOES.map((o) => (
                <button
                  key={o.valor}
                  type="button"
                  role="radio"
                  aria-checked={ocupar === o.valor}
                  onClick={() => setOcupar(o.valor)}
                  className={`inline-flex h-10 min-h-11 items-center rounded-lg px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink md:min-h-10 ${
                    ocupar === o.valor ? 'bg-brand text-on-brand' : 'bg-muted text-ink-muted hover:text-ink'
                  }`}
                >
                  {o.rotulo}
                </button>
              ))}
            </div>
          </fieldset>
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
              Abrir OS
            </Button>
          </div>
        </form>
      )}
    </Folha>
  );
}
