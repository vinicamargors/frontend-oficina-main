import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { Button, Field, Panel, Skeleton } from '../../components/ui';
import { CLASSE_CAMPO } from '../../components/ui/campo';
import type { AgendaConfig, DiaGradeAgenda, TipoAtendimento } from '../../types';

const DIAS = [
  { chave: '1', nome: 'Segunda' },
  { chave: '2', nome: 'Terça' },
  { chave: '3', nome: 'Quarta' },
  { chave: '4', nome: 'Quinta' },
  { chave: '5', nome: 'Sexta' },
  { chave: '6', nome: 'Sábado' },
  { chave: '0', nome: 'Domingo' },
];
const hm = (v: string | null | undefined) => (v ?? '').slice(0, 5);
const SEM_ALMOCO = { almoco_inicio: null, almoco_fim: null };

type LinhaTipo = { id: string | null; nome: string; duracao: string; removido: boolean };

/** Aba "Agenda" da Oficina (só dono/master): vagas, expediente de cada dia, +Sáb/+Dom e os tipos de atendimento. */
export function SecaoAgenda({ empresaId }: { empresaId: string }) {
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [config, setConfig] = useState<AgendaConfig | null>(null);
  const [vagas, setVagas] = useState('1');
  const [grade, setGrade] = useState<Record<string, DiaGradeAgenda>>({});
  const [sab, setSab] = useState(false);
  const [dom, setDom] = useState(false);
  const [tipos, setTipos] = useState<LinhaTipo[]>([]);
  const [originais, setOriginais] = useState<TipoAtendimento[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  const preencher = useCallback((c: AgendaConfig, t: TipoAtendimento[]) => {
    setConfig(c);
    setVagas(String(c.vagas));
    setGrade(c.grade_semanal);
    setSab(c.exibir_sabado);
    setDom(c.exibir_domingo);
    setOriginais(t);
    setTipos(t.filter((x) => x.ativo).map((x) => ({ id: x.id, nome: x.nome, duracao: String(x.duracao_min), removido: false })));
  }, []);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroCarga(null);
    try {
      const r = await api.agendaConfig(empresaId);
      preencher(r.config, r.tipos);
    } catch (e) {
      setErroCarga(e instanceof Error ? e.message : 'Não foi possível carregar a agenda.');
    } finally {
      setCarregando(false);
    }
  }, [empresaId, preencher]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const mexerDia = (chave: string, mudanca: Partial<DiaGradeAgenda>) => {
    setSalvo(false);
    setGrade((g) => ({ ...g, [chave]: { ...g[chave], ...mudanca } }));
  };

  const salvar = async () => {
    setErro(null);
    setSalvo(false);
    const n = Number(vagas);
    if (!Number.isInteger(n) || n < 1 || n > 50) return setErro('Vagas: informe de 1 a 50.');
    for (const d of DIAS) {
      const g = grade[d.chave];
      if (!g?.ativo) continue;
      if (!g.inicio || !g.fim || hm(g.inicio) >= hm(g.fim)) return setErro(`${d.nome}: o expediente precisa abrir antes de fechar.`);
      const ai = hm(g.almoco_inicio);
      const af = hm(g.almoco_fim);
      if (!!ai !== !!af || (ai && (ai >= af || ai < hm(g.inicio) || af > hm(g.fim)))) return setErro(`${d.nome}: o almoço precisa ter início e fim dentro do expediente.`);
    }
    for (const t of tipos) {
      if (t.removido) continue;
      const dur = Number(t.duracao);
      if (t.nome.trim().length < 2 || !Number.isInteger(dur) || dur < 15 || dur > 1440) return setErro('Tipos de atendimento: nome com 2+ letras e duração de 15 a 1440 minutos.');
    }
    setSalvando(true);
    try {
      await api.salvarAgendaConfig(empresaId, { vagas: n, grade_semanal: grade, exibir_sabado: sab, exibir_domingo: dom });
      for (const [i, t] of tipos.entries()) {
        const dur = Number(t.duracao);
        if (t.id && t.removido) await api.desativarTipoAgenda(empresaId, t.id);
        else if (t.id) {
          // só grava o que mudou
          const antes = originais.find((o) => o.id === t.id);
          if (antes && antes.nome === t.nome.trim() && antes.duracao_min === dur) continue;
          await api.atualizarTipoAgenda(empresaId, t.id, { nome: t.nome.trim(), duracao_min: dur, ordem: i });
        } else if (!t.removido) await api.criarTipoAgenda(empresaId, { nome: t.nome.trim(), duracao_min: dur, ordem: i });
      }
      const r = await api.agendaConfig(empresaId);
      preencher(r.config, r.tipos);
      setSalvo(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  };

  if (carregando) {
    return (
      <Panel className="h-56">
        <Skeleton linhas={4} />
      </Panel>
    );
  }
  if (erroCarga || !config) {
    return (
      <Panel espaco="lg" className="space-y-4">
        <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erroCarga ?? 'Não foi possível carregar a agenda.'}</span>
        </p>
        <Button variante="secundario" onClick={() => void carregar()}>
          Tentar novamente
        </Button>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <Panel espaco="lg" className="space-y-4">
        <div>
          <h3 className="text-base font-semibold text-ink">Vagas</h3>
          <p className="text-sm text-ink-muted text-pretty">Quantos carros cabem ao mesmo tempo na oficina (elevadores e baias). A agenda e o link público usam esse número.</p>
        </div>
        <div className="max-w-40">
          <Field rotulo="Vagas">
            <input type="number" inputMode="numeric" min={1} max={50} className={CLASSE_CAMPO} value={vagas} onChange={(e) => (setSalvo(false), setVagas(e.target.value))} />
          </Field>
        </div>
      </Panel>

      <Panel espaco="lg" className="space-y-4">
        <div>
          <h3 className="text-base font-semibold text-ink">Expediente</h3>
          <p className="text-sm text-ink-muted text-pretty">Horário de cada dia e o intervalo de almoço (deixe em branco se não houver).</p>
        </div>
        <div className="space-y-3">
          {DIAS.map(({ chave, nome }) => {
            const g = grade[chave] ?? { ativo: false, inicio: null, fim: null, ...SEM_ALMOCO };
            return (
              <fieldset key={chave} className="grid grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[7rem_auto_1fr]" aria-label={nome}>
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-ink md:min-h-10">
                  <input type="checkbox" className="h-4 w-4 accent-brand" checked={g.ativo} onChange={(e) => mexerDia(chave, e.target.checked ? { ativo: true, inicio: g.inicio ?? '08:00', fim: g.fim ?? '18:00' } : { ativo: false })} />
                  {nome}
                </label>
                {g.ativo ? (
                  <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-4">
                    <input type="time" aria-label={`${nome}: abre`} className={CLASSE_CAMPO} value={hm(g.inicio)} onChange={(e) => mexerDia(chave, { inicio: e.target.value })} />
                    <input type="time" aria-label={`${nome}: fecha`} className={CLASSE_CAMPO} value={hm(g.fim)} onChange={(e) => mexerDia(chave, { fim: e.target.value })} />
                    <input type="time" aria-label={`${nome}: almoço começa`} className={CLASSE_CAMPO} value={hm(g.almoco_inicio)} onChange={(e) => mexerDia(chave, { almoco_inicio: e.target.value || null })} />
                    <input type="time" aria-label={`${nome}: almoço termina`} className={CLASSE_CAMPO} value={hm(g.almoco_fim)} onChange={(e) => mexerDia(chave, { almoco_fim: e.target.value || null })} />
                  </div>
                ) : (
                  <span className="text-sm text-ink-subtle">Fechado</span>
                )}
              </fieldset>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink md:min-h-10">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={sab} onChange={(e) => (setSalvo(false), setSab(e.target.checked))} />
            Mostrar sábado na semana (+Sáb)
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink md:min-h-10">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={dom} onChange={(e) => (setSalvo(false), setDom(e.target.checked))} />
            Mostrar domingo na semana (+Dom)
          </label>
        </div>
      </Panel>

      <Panel espaco="lg" className="space-y-4">
        <div>
          <h3 className="text-base font-semibold text-ink">Tipos de atendimento</h3>
          <p className="text-sm text-ink-muted text-pretty">A duração do tipo vira o tamanho do agendamento. Reservas de vaga têm duração livre.</p>
        </div>
        <ul className="space-y-2">
          {tipos.map((t, i) =>
            t.removido ? null : (
              <li key={t.id ?? `novo-${i}`} className="grid grid-cols-[1fr_6rem_auto] items-center gap-2">
                <input aria-label="Nome do tipo" className={CLASSE_CAMPO} value={t.nome} maxLength={60} onChange={(e) => (setSalvo(false), setTipos((l) => l.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x))))} />
                <input aria-label="Duração em minutos" type="number" inputMode="numeric" min={15} max={1440} className={CLASSE_CAMPO} value={t.duracao} onChange={(e) => (setSalvo(false), setTipos((l) => l.map((x, j) => (j === i ? { ...x, duracao: e.target.value } : x))))} />
                <Button variante="fantasma" tamanho="sm" aria-label={`Desativar ${t.nome || 'tipo'}`} title="Desativar" className="w-11 !px-0 text-danger hover:text-danger md:w-8" onClick={() => (setSalvo(false), setTipos((l) => l.map((x, j) => (j === i ? { ...x, removido: true } : x))))}>
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </li>
            )
          )}
        </ul>
        <Button variante="secundario" tamanho="sm" icone={Plus} onClick={() => (setSalvo(false), setTipos((l) => [...l, { id: null, nome: '', duracao: '60', removido: false }]))}>
          Adicionar tipo
        </Button>
      </Panel>

      {erro && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erro}</span>
        </p>
      )}
      {salvo && (
        <p role="status" className="text-sm font-medium text-success">
          Configurações da agenda salvas.
        </p>
      )}
      <div className="flex justify-end">
        <Button carregando={salvando} onClick={() => void salvar()}>
          Salvar agenda
        </Button>
      </div>
    </div>
  );
}
