import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { api } from '../../api/client';
import { Folha } from '../../components/Folha';
import { Button, Field } from '../../components/ui';
import { CLASSE_CAMPO } from '../../components/ui/campo';
import { lerErro } from './erroAgenda';
import { fimDoExpedienteHoje, isoBR, maisMinutos } from './tempo';

/** Botão "Reservar vaga" da bancada: a OS passa a ocupar uma vaga da agenda, com início agora e fim livre. */
export function ReservarVaga({ empresaId, osId, nome, carro, placa }: { empresaId: string; osId: string; nome?: string | null; carro?: string | null; placa?: string | null }) {
  const [aberto, setAberto] = useState(false);
  const [dia, setDia] = useState('');
  const [hora, setHora] = useState('18:00');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ mensagem: string; fim: string } | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  const abrir = () => {
    setErro(null);
    setAviso(null);
    setFeito(null);
    setDia(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }));
    setAberto(true);
  };

  const reservar = async (fim: string, forcar = false) => {
    setSalvando(true);
    setErro(null);
    try {
      await api.criarEventoAgenda(empresaId, {
        tipo: 'RESERVA',
        os_id: osId,
        inicio: new Date().toISOString(),
        fim,
        cliente_nome: nome ?? undefined,
        carro: carro ?? undefined,
        placa: placa ?? undefined,
        forcar,
      });
      setAviso(null);
      setFeito('Vaga reservada. Ela aparece na Agenda.');
    } catch (e) {
      const { conflito, mensagem } = lerErro(e);
      if (conflito) setAviso({ mensagem, fim });
      else setErro(mensagem);
    } finally {
      setSalvando(false);
    }
  };

  // "Até o fim do dia" lê a grade da oficina; se a configuração não carregar, cai no padrão do backend (daqui a 1 h).
  const atalho = async (dias: number) => {
    const cfg = await api.agendaConfig(empresaId).then((r) => r.config).catch(() => null);
    const fimDia = fimDoExpedienteHoje(cfg?.grade_semanal);
    await reservar(dias ? maisMinutos(fimDia, dias * 24 * 60) : fimDia);
  };

  return (
    <>
      <Button variante="fantasma" tamanho="sm" icone={CalendarDays} onClick={abrir}>
        Reservar vaga
      </Button>
      <Folha aberto={aberto} titulo="Reservar vaga" aoCancelar={() => setAberto(false)} bloquearFechar={salvando}>
        {feito ? (
          <div className="space-y-4">
            <p role="status" className="text-sm text-ink">
              {feito}
            </p>
            <div className="flex justify-end">
              <Button onClick={() => setAberto(false)}>Fechar</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted text-pretty">O carro desta OS ocupa uma vaga a partir de agora. Até quando?</p>
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" disabled={salvando} onClick={() => void atalho(0)}>
                Até o fim do dia
              </Button>
              <Button variante="secundario" disabled={salvando} onClick={() => void atalho(1)}>
                +1 dia
              </Button>
              <Button variante="secundario" disabled={salvando} onClick={() => void atalho(3)}>
                +3 dias
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field rotulo="Ou escolha o fim: dia">
                <input type="date" className={CLASSE_CAMPO} value={dia} onChange={(e) => setDia(e.target.value)} />
              </Field>
              <Field rotulo="Hora">
                <input type="time" step={1800} className={CLASSE_CAMPO} value={hora} onChange={(e) => setHora(e.target.value)} />
              </Field>
            </div>
            {aviso && (
              <p role="alert" className="rounded-lg bg-warning/15 px-3 py-2 text-sm text-ink">
                {aviso.mensagem}
              </p>
            )}
            {erro && (
              <p role="alert" className="text-sm text-danger">
                {erro}
              </p>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variante="fantasma" onClick={() => setAberto(false)} disabled={salvando}>
                Cancelar
              </Button>
              {aviso ? (
                <Button carregando={salvando} onClick={() => void reservar(aviso.fim, true)}>
                  Reservar mesmo assim
                </Button>
              ) : (
                <Button carregando={salvando} disabled={!dia || !hora} onClick={() => void reservar(isoBR(dia, hora))}>
                  Reservar até a data escolhida
                </Button>
              )}
            </div>
          </div>
        )}
      </Folha>
    </>
  );
}
