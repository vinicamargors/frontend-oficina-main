import { Ban, ChevronLeft, ChevronRight, Tv } from 'lucide-react';
import { Button, Tabs } from '../../components/ui';
import type { VisaoAgenda } from '../../types';

const VISOES = [
  { id: 'dia', rotulo: 'Dia' },
  { id: 'semana', rotulo: 'Semana' },
  { id: 'mes', rotulo: 'Mês' },
];

function Alternar({ rotulo, ligado, aoAlternar }: { rotulo: string; ligado: boolean; aoAlternar: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={ligado}
      onClick={aoAlternar}
      className={`inline-flex h-9 min-h-11 items-center rounded-full px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:min-h-9 ${
        ligado ? 'bg-brand/20 text-ink' : 'bg-muted text-ink-muted hover:text-ink'
      }`}
    >
      {rotulo}
    </button>
  );
}

/**
 * Barra da Agenda: ‹ Hoje ›, título do período, Dia/Semana/Mês, +Sáb/+Dom (só na Semana) e as ações.
 */
export function BarraAgenda({
  visao,
  titulo,
  aoMudarVisao,
  aoNavegar,
  aoIrParaHoje,
  exibirSab,
  exibirDom,
  aoAlternarSab,
  aoAlternarDom,
  onAgendar,
  onBloquear,
  onModoTV,
}: {
  visao: VisaoAgenda;
  titulo: string;
  aoMudarVisao: (v: VisaoAgenda) => void;
  aoNavegar: (passo: -1 | 1) => void;
  aoIrParaHoje: () => void;
  exibirSab: boolean;
  exibirDom: boolean;
  aoAlternarSab: () => void;
  aoAlternarDom: () => void;
  onAgendar?: () => void;
  onBloquear?: () => void;
  onModoTV?: () => void;
}) {
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button variante="fantasma" tamanho="sm" aria-label="Período anterior" onClick={() => aoNavegar(-1)}>
              <ChevronLeft size={16} aria-hidden="true" />
            </Button>
            <Button variante="secundario" tamanho="sm" onClick={aoIrParaHoje}>
              Hoje
            </Button>
            <Button variante="fantasma" tamanho="sm" aria-label="Próximo período" onClick={() => aoNavegar(1)}>
              <ChevronRight size={16} aria-hidden="true" />
            </Button>
          </div>
          <h2 aria-live="polite" className="min-w-0 text-lg font-semibold text-ink text-balance">
            {titulo}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onModoTV && (
            <Button variante="fantasma" icone={Tv} onClick={onModoTV}>
              Modo TV
            </Button>
          )}
          <Button variante="secundario" icone={Ban} onClick={onBloquear}>
            Bloquear
          </Button>
          <Button onClick={onAgendar}>+ Agendar</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs itens={VISOES} ativo={visao} aoMudar={(id) => aoMudarVisao(id as VisaoAgenda)} rotuloGrupo="Visão da agenda" idPainel="painel-agenda" />
        {visao === 'semana' && (
          <div className="flex items-center gap-2">
            <Alternar rotulo="+Sáb" ligado={exibirSab} aoAlternar={aoAlternarSab} />
            <Alternar rotulo="+Dom" ligado={exibirDom} aoAlternar={aoAlternarDom} />
          </div>
        )}
      </div>
    </div>
  );
}
