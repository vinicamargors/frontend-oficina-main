import { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { api } from '../api/client';
import type { RegistroPonto, Usuario } from '../types';
import { Button } from './ui';

export function usuarioBatePonto(user: Usuario | null | undefined): boolean {
  if (!user) return false;
  if (typeof user.bate_ponto === 'boolean') return user.bate_ponto;
  return user.cargo !== 'DONO' && user.cargo !== 'master';
}

interface LembreteJanela {
  tipo: RegistroPonto['tipo'];
  chave: string;
  titulo: string;
  descricao: string;
}

function minutosDoDia(horaStr: string): number | null {
  const [h, m] = (horaStr || '').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function descobrirJanelaLembrete(pontosHoje: RegistroPonto[], agora: Date = new Date()): LembreteJanela | null {
  const tipos = new Set(pontosHoje.map((p) => p.tipo));
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

  // 1. Saída (17h–18h)
  if (minutosAgora >= 17 * 60 && minutosAgora < 18 * 60 && !tipos.has('SAIDA')) {
    return {
      tipo: 'SAIDA',
      chave: 'SAIDA',
      titulo: 'Hora de bater o ponto de saída',
      descricao: 'Já está entre 17h e 18h e sua saída ainda não foi registrada hoje.',
    };
  }

  // 2. Volta do almoço (13h–14h ou >= 60 min após saída para almoço)
  const almocoSaida = pontosHoje.find((p) => p.tipo === 'ALMOCO_SAIDA');
  const minAlmocoSaida = almocoSaida ? minutosDoDia(almocoSaida.hora) : null;
  const passouUmaHoraAlmoco = minAlmocoSaida !== null && minutosAgora - minAlmocoSaida >= 60;
  if (!tipos.has('ALMOCO_RETORNO') && ((minutosAgora >= 13 * 60 && minutosAgora < 14 * 60) || passouUmaHoraAlmoco)) {
    return {
      tipo: 'ALMOCO_RETORNO',
      chave: 'ALMOCO_RETORNO',
      titulo: 'Hora de registrar a volta do almoço',
      descricao: 'Não esqueça de marcar seu retorno do intervalo no ponto.',
    };
  }

  // 3. Saída para almoço (12h–13h)
  if (minutosAgora >= 12 * 60 && minutosAgora < 13 * 60 && !tipos.has('ALMOCO_SAIDA')) {
    return {
      tipo: 'ALMOCO_SAIDA',
      chave: 'ALMOCO_SAIDA',
      titulo: 'Hora de bater a saída para o almoço',
      descricao: 'Estamos na janela do almoço (12h às 13h) e seu ponto ainda não foi registrado.',
    };
  }

  // 4. Primeira entrada do dia (se ainda não registrou entrada hoje)
  if (!tipos.has('ENTRADA')) {
    return {
      tipo: 'ENTRADA',
      chave: 'ENTRADA',
      titulo: 'Bom dia! Hora de bater o ponto',
      descricao: 'Você ainda não registrou sua entrada de hoje.',
    };
  }

  return null;
}

function chaveStorage(userId: string, janela: string, agora: Date): string {
  const yyyy = agora.getFullYear();
  const mm = String(agora.getMonth() + 1).padStart(2, '0');
  const dd = String(agora.getDate()).padStart(2, '0');
  return `mecanify_toast_ponto:${userId}:${yyyy}-${mm}-${dd}:${janela}`;
}

export function LembretePontoToast({
  user,
  empresaId,
  onBaterPonto,
}: {
  user: Usuario;
  empresaId: string;
  onBaterPonto: (tipo: RegistroPonto['tipo']) => void;
}) {
  const [lembrete, setLembrete] = useState<LembreteJanela | null>(null);
  const elegivel = usuarioBatePonto(user) && Boolean(empresaId);

  useEffect(() => {
    if (!elegivel) {
      setLembrete(null);
      return;
    }

    let ativo = true;
    const verificar = async () => {
      try {
        const pontos = await api.listarMeusPontosHoje(empresaId);
        if (!ativo) return;
        const agora = new Date();
        const candidato = descobrirJanelaLembrete(pontos, agora);
        if (!candidato) return;
        const k = chaveStorage(user.id, candidato.chave, agora);
        if (window.localStorage.getItem(k) === '1') return;
        window.localStorage.setItem(k, '1');
        setLembrete(candidato);
      } catch {
        // Silencioso: lembrete nunca bloqueia navegação
      }
    };

    void verificar();
    const id = window.setInterval(() => {
      void verificar();
    }, 60_000);

    return () => {
      ativo = false;
      window.clearInterval(id);
    };
  }, [elegivel, empresaId, user.id]);

  if (!lembrete) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="print:hidden fixed bottom-20 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line-strong bg-surface p-4 shadow-xl lg:bottom-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand-ink">
          <Clock size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{lembrete.titulo}</p>
          <p className="mt-0.5 text-xs text-ink-muted text-pretty">{lembrete.descricao}</p>
          <div className="mt-3 flex items-center gap-2">
            <Button
              tamanho="sm"
              onClick={() => {
                const t = lembrete.tipo;
                setLembrete(null);
                onBaterPonto(t);
              }}
            >
              Bater ponto
            </Button>
            <Button variante="fantasma" tamanho="sm" onClick={() => setLembrete(null)}>
              Agora não
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setLembrete(null)}
          aria-label="Fechar lembrete de ponto"
          className="rounded-lg p-1 text-ink-subtle hover:bg-muted hover:text-ink"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
