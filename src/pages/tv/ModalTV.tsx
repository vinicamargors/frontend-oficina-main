import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Tv } from 'lucide-react';
import { api } from '../../api/client';
import { Folha } from '../../components/Folha';
import { Button, Field } from '../../components/ui';
import { CLASSE_CAMPO } from '../../components/ui/campo';
import type { SessaoTVAberta } from '../../types';

const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

/** Conecta uma TV pelo código de 4 dígitos que ela mostra em /tv e lista as TVs conectadas, com desconectar uma ou todas. */
export function ModalTV({ empresaId, aberto, aoFechar, codigoInicial = '' }: { empresaId: string; aberto: boolean; aoFechar: () => void; codigoInicial?: string }) {
  const [codigo, setCodigo] = useState('');
  const [sessoes, setSessoes] = useState<SessaoTVAberta[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    api
      .sessoesTV(empresaId)
      .then((r) => setSessoes(r.sessoes))
      .catch(() => setSessoes([]));
  }, [empresaId]);

  useEffect(() => {
    if (!aberto) return;
    setCodigo(codigoInicial.replace(/\D/g, '').slice(0, 4));
    setMsg(null);
    setErro(null);
    carregar();
  }, [aberto, codigoInicial, carregar]);

  const conectar = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(codigo)) return setErro('Digite os 4 números que aparecem na TV.');
    setOcupado(true);
    setErro(null);
    setMsg(null);
    try {
      await api.parearTV(empresaId, codigo);
      setCodigo('');
      setMsg('TV conectada. Em alguns segundos ela mostra o pátio.');
      carregar();
    } catch (er) {
      setErro(er instanceof Error ? er.message : 'Não foi possível conectar a TV.');
    } finally {
      setOcupado(false);
    }
  };

  const revogar = async (id?: string) => {
    setOcupado(true);
    setErro(null);
    try {
      const r = await api.revogarTV(empresaId, id);
      setSessoes(r.sessoes);
      setMsg(id ? 'TV desconectada.' : 'Todas as TVs foram desconectadas.');
    } catch (er) {
      setErro(er instanceof Error ? er.message : 'Não foi possível desconectar.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Folha aberto={aberto} titulo="Modo TV" aoCancelar={aoFechar} bloquearFechar={ocupado} focoInicial="primeiro-campo">
      <div className="space-y-5">
        <p className="text-sm text-ink-muted text-pretty">
          Na TV, abra <strong className="text-ink">app.mecanify.com.br/tv</strong> e digite aqui o código que aparecer. A TV mostra o pátio e as chegadas, sem valores.
        </p>
        <form onSubmit={conectar} className="flex items-end gap-2">
          <div className="w-40">
            <Field rotulo="Código da TV">
              <input
                className={`${CLASSE_CAMPO} text-center font-mono text-lg tracking-[0.4em]`}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </Field>
          </div>
          <Button type="submit" icone={Tv} carregando={ocupado}>
            Conectar
          </Button>
        </form>
        {msg && (
          <p role="status" className="text-sm text-ink">
            {msg}
          </p>
        )}
        {erro && (
          <p role="alert" className="text-sm text-danger">
            {erro}
          </p>
        )}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">
            {sessoes == null ? 'TVs conectadas' : sessoes.length === 1 ? '1 TV conectada' : `${sessoes.length} TVs conectadas`}
          </h3>
          {sessoes && sessoes.length > 0 && (
            <ul className="divide-y divide-line rounded-xl bg-muted/40">
              {sessoes.map((s, i) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium text-ink">TV {i + 1}</span>
                    <span className="block text-ink-muted">
                      Conectada {quando(s.pareado_em)} · última atualização {quando(s.ultimo_acesso)}
                    </span>
                  </span>
                  <Button variante="fantasma" tamanho="sm" disabled={ocupado} onClick={() => void revogar(s.id)} aria-label={`Desconectar TV ${i + 1}`}>
                    Desconectar
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {sessoes && sessoes.length > 1 && (
            <Button variante="fantasma" className="text-danger hover:text-danger" disabled={ocupado} onClick={() => void revogar()}>
              Desconectar todas
            </Button>
          )}
        </div>
      </div>
    </Folha>
  );
}
