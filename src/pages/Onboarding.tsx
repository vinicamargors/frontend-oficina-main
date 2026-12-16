import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { api } from '../api/client';
import { Button, Logo } from '../components/ui';
import { CLASSE_CAMPO } from '../components/ui/campo';
import { PERGUNTAS, faixa, respostasParaPayload, sugereEquipe, type Pergunta, type Respostas } from './onboarding/perguntas';

const BOTAO_OPCAO =
  'min-h-14 w-full rounded-2xl bg-surface px-5 py-3 text-left text-base font-medium text-ink ring-1 ring-line transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:text-lg';

function Outro({ tipo, aoConfirmar }: { tipo: 'horario' | 'faixa'; aoConfirmar: (valor: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [ini, setIni] = useState(tipo === 'horario' ? '08:00' : '12:00');
  const [fim, setFim] = useState(tipo === 'horario' ? '18:00' : '13:00');
  const rotulo = tipo === 'horario' ? 'expediente' : 'almoço';
  if (!aberto)
    return (
      <button type="button" className={BOTAO_OPCAO} onClick={() => setAberto(true)}>
        Outro horário
      </button>
    );
  return (
    <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium text-ink">
          Início do {rotulo}
          <input type="time" className={`${CLASSE_CAMPO} mt-1`} value={ini} onChange={(e) => setIni(e.target.value)} />
        </label>
        <label className="text-sm font-medium text-ink">
          Fim do {rotulo}
          <input type="time" className={`${CLASSE_CAMPO} mt-1`} value={fim} onChange={(e) => setFim(e.target.value)} />
        </label>
        <Button disabled={!ini || !fim || ini >= fim} onClick={() => aoConfirmar(faixa(ini, fim))}>
          Confirmar
        </Button>
      </div>
      {ini && fim && ini >= fim && <p className="mt-2 text-sm text-danger">O início precisa ser antes do fim.</p>}
    </div>
  );
}

/**
 * Primeira tela de quem acabou de cadastrar a oficina: uma pergunta por vez, em botões. Cada resposta vira configuração
 * normal (nada fica só aqui); Pular mantém o padrão. `aoConcluir('equipe')` leva a convidar a equipe.
 */
export function Onboarding({ empresaId, aoConcluir }: { empresaId: string; aoConcluir: (destino?: 'equipe') => void }) {
  const [passo, setPasso] = useState(0);
  const [respostas, setRespostas] = useState<Respostas>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fim = passo >= PERGUNTAS.length;
  const pergunta: Pergunta | undefined = PERGUNTAS[passo];

  const responder = (valor: string | null) => {
    if (!pergunta) return;
    setRespostas((r) => {
      const nova = { ...r };
      if (valor === null) delete nova[pergunta.id];
      else nova[pergunta.id] = valor;
      return nova;
    });
    setPasso((p) => p + 1);
  };

  const concluir = async (destino?: 'equipe') => {
    setEnviando(true);
    setErro(null);
    try {
      await api.concluirOnboarding(empresaId, respostasParaPayload(respostas));
      aoConcluir(destino);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar agora.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-canvas text-ink" data-testid="onboarding">
      <header className="flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <Logo tamanho={28} />
        {!fim && (
          <Button variante="fantasma" onClick={() => responder(null)}>
            Pular
          </Button>
        )}
      </header>
      <div
        role="progressbar"
        aria-label="Progresso"
        aria-valuemin={0}
        aria-valuemax={PERGUNTAS.length}
        aria-valuenow={Math.min(passo, PERGUNTAS.length)}
        className="mx-5 h-1 overflow-hidden rounded-full bg-muted md:mx-8"
      >
        <div className="h-full rounded-full bg-brand transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(Math.min(passo, PERGUNTAS.length) / PERGUNTAS.length) * 100}%` }} />
      </div>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-8">
        <div key={passo} className="onb-entra">
          {pergunta ? (
            <>
              <p className="text-sm font-medium text-ink-muted">
                {passo + 1} de {PERGUNTAS.length}
              </p>
              <h1 className="mt-2 text-2xl font-semibold text-balance md:text-3xl">{pergunta.titulo}</h1>
              {pergunta.dica && <p className="mt-2 text-sm text-ink-muted text-pretty md:text-base">{pergunta.dica}</p>}
              <div className="mt-6 space-y-3">
                {pergunta.opcoes.map((o) => (
                  <button key={o.valor} type="button" className={BOTAO_OPCAO} aria-pressed={respostas[pergunta.id] === o.valor} onClick={() => responder(o.valor)}>
                    {o.rotulo}
                  </button>
                ))}
                {pergunta.outro && <Outro tipo={pergunta.outro} aoConfirmar={responder} />}
              </div>
              {passo > 0 && (
                <Button variante="fantasma" icone={ArrowLeft} className="mt-6" onClick={() => setPasso((p) => p - 1)}>
                  Voltar
                </Button>
              )}
            </>
          ) : (
            <>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand/15 text-brand-ink">
                <Check size={24} aria-hidden="true" />
              </span>
              <h1 className="mt-4 text-2xl font-semibold text-balance md:text-3xl">Tudo pronto</h1>
              <p className="mt-2 text-ink-muted text-pretty">
                Sua oficina está configurada. Tudo o que você respondeu pode ser mudado depois em <strong>Dados da oficina</strong> e em <strong>Configurar</strong>, na Agenda.
              </p>
              {sugereEquipe(respostas) && <p className="mt-3 text-ink-muted text-pretty">Como mais gente vai usar, convide a equipe agora e cada um entra com o próprio acesso.</p>}
              {erro && (
                <p role="alert" className="mt-4 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
                  {erro}
                </p>
              )}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Button disabled={enviando} onClick={() => void concluir()}>
                  {enviando ? 'Salvando…' : 'Começar'}
                </Button>
                {sugereEquipe(respostas) && (
                  <Button variante="secundario" disabled={enviando} onClick={() => void concluir('equipe')}>
                    Convidar equipe
                  </Button>
                )}
                {erro && (
                  <Button variante="fantasma" disabled={enviando} onClick={() => (setErro(null), setPasso(0))}>
                    Revisar respostas
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
