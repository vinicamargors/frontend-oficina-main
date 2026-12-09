import { useState } from 'react';
import { AlertTriangle, MessageCircle } from 'lucide-react';
import { Button, Field, classesBotao } from './ui';
import { Folha } from './Folha';
import { linkWhatsApp } from '../lib/format';
import { CancelarAssinaturaPayload } from '../types';

const MOTIVOS = [
  {
    id: 'preco',
    rotulo: 'Preço alto para o momento da oficina',
    submotivos: ['Orçamento apertado este mês', 'Achei caro frente ao que uso', 'Preciso de um plano intermediário'],
  },
  {
    id: 'recurso',
    rotulo: 'Faltou algum recurso essencial',
    submotivos: ['Emissão de nota fiscal', 'Integração com autopeças / catálogo', 'Outro recurso específico'],
  },
  {
    id: 'equipe',
    rotulo: 'A equipe não se adaptou ao sistema',
    submotivos: ['Falta de tempo para treinar mecânicos', 'Preferem continuar no papel/planilha', 'Dificuldade no celular'],
  },
  {
    id: 'pausa',
    rotulo: 'Pausei ou encerrei as atividades da oficina',
    submotivos: ['Pausa temporária / reforma', 'Encerramento da oficina', 'Mudança de sócio'],
  },
  {
    id: 'concorrente',
    rotulo: 'Estou migrando para outro sistema',
    submotivos: ['Já usava outro antes', 'Outro sistema ofereceu condição melhor', 'Faltou integração contábil'],
  },
  {
    id: 'outro',
    rotulo: 'Outro motivo',
    submotivos: ['Atendimento / suporte', 'Instabilidade ou erro', 'Outro'],
  },
];

const WHATSAPP_SUPORTE = '5551999999999';

export function ModalCancelamentoAssinatura({
  aberto,
  nomePlano,
  acessoAte,
  nomeOficina,
  aoFechar,
  aoConfirmar,
}: {
  aberto: boolean;
  nomePlano: string;
  acessoAte?: string | null;
  nomeOficina?: string;
  aoFechar: () => void;
  aoConfirmar: (payload: CancelarAssinaturaPayload) => Promise<void>;
}) {
  const [etapa, setEtapa] = useState<1 | 2 | 3 | 4>(1);
  const [motivoId, setMotivoId] = useState('');
  const [submotivo, setSubmotivo] = useState('');
  const [oQueFaltou, setOQueFaltou] = useState('');
  const [comentario, setComentario] = useState('');
  const [aceitaContato, setAceitaContato] = useState(true);
  const [confirmacaoTexto, setConfirmacaoTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const motivoObj = MOTIVOS.find((m) => m.id === motivoId);

  const resetarEFechar = () => {
    if (enviando) return;
    setEtapa(1);
    setMotivoId('');
    setSubmotivo('');
    setOQueFaltou('');
    setComentario('');
    setAceitaContato(true);
    setConfirmacaoTexto('');
    setErro(null);
    aoFechar();
  };

  const handleConfirmar = async () => {
    if (confirmacaoTexto.trim().toUpperCase() !== 'CANCELAR' || !motivoObj) return;
    setEnviando(true);
    setErro(null);
    try {
      await aoConfirmar({
        motivo_principal: motivoObj.rotulo,
        submotivo: submotivo || undefined,
        o_que_faltou: oQueFaltou.trim() || undefined,
        comentario: comentario.trim() || undefined,
        aceita_contato: aceitaContato,
      });
      resetarEFechar();
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível concluir o cancelamento agora.');
    } finally {
      setEnviando(false);
    }
  };

  const podeAvancarEtapa2 =
    submotivo.trim() !== '' && (oQueFaltou.trim().length >= 3 || comentario.trim().length >= 10);

  return (
    <Folha
      aberto={aberto}
      titulo={`Cancelar assinatura (${etapa}/4)`}
      aoCancelar={resetarEFechar}
      tamanho="lg"
      fecharNoFundo={false}
      bloquearFechar={enviando}
    >
      {etapa === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Antes de encerrar o plano <strong className="text-ink">{nomePlano}</strong>, conta para a gente qual é o principal motivo:
          </p>
          <fieldset className="space-y-2">
            <legend className="sr-only">Motivo principal do cancelamento</legend>
            {MOTIVOS.map((m) => (
              <label
                key={m.id}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                  motivoId === m.id ? 'bg-brand/15 text-ink' : 'bg-muted text-ink hover:bg-line'
                }`}
              >
                <input
                  type="radio"
                  name="motivo-cancelamento"
                  value={m.id}
                  checked={motivoId === m.id}
                  onChange={() => {
                    setMotivoId(m.id);
                    setSubmotivo('');
                  }}
                  className="h-4 w-4 accent-brand"
                />
                {m.rotulo}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundario" onClick={resetarEFechar}>
              Voltar para a oficina
            </Button>
            <Button disabled={!motivoObj} onClick={() => setEtapa(2)}>
              Continuar
            </Button>
          </div>
        </div>
      )}

      {etapa === 2 && motivoObj && (
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Precisamos de mais alguns detalhes para melhorar o Mecanify e registrar sua saída:
          </p>
          <Field rotulo="O que aconteceu exatamente? *">
            <select
              value={submotivo}
              onChange={(e) => setSubmotivo(e.target.value)}
              required
            >
              <option value="">Selecione uma opção…</option>
              {motivoObj.submotivos.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>

          <Field rotulo="O que faria você continuar usando o Mecanify? *">
            <input
              type="text"
              value={oQueFaltou}
              onChange={(e) => setOQueFaltou(e.target.value)}
              placeholder="Ex.: Treinamento rápido com a equipe, desconto no ciclo…"
              maxLength={500}
            />
          </Field>

          <Field rotulo="Comentário adicional">
            <textarea
              rows={3}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder="Conte com suas palavras o que podemos ajustar."
              maxLength={1000}
            />
          </Field>

          <label className="flex cursor-pointer items-center gap-3 text-sm text-ink">
            <input
              type="checkbox"
              checked={aceitaContato}
              onChange={(e) => setAceitaContato(e.target.checked)}
              className="h-4 w-4 rounded accent-brand"
            />
            Autorizo receber contato do responsável pelo Mecanify para resolver isso antes de perder os dados
          </label>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button variante="fantasma" onClick={() => setEtapa(1)}>
              Voltar
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variante="secundario" onClick={resetarEFechar}>
                Manter plano ativo
              </Button>
              <Button disabled={!podeAvancarEtapa2} onClick={() => setEtapa(3)}>
                Avançar
              </Button>
            </div>
          </div>
        </div>
      )}

      {etapa === 3 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm text-ink space-y-2">
            <p className="font-semibold">Quer conversar antes de cancelar?</p>
            <p className="text-ink-muted">
              Podemos ajustar seu plano, treinar a equipe ou pausar temporariamente sem você perder o histórico de clientes, veículos e ordens de serviço.
            </p>
            <a
              href={linkWhatsApp(
                WHATSAPP_SUPORTE,
                `Olá! Sou da oficina ${nomeOficina || ''} e pensei em cancelar o plano ${nomePlano} por conta de: ${motivoObj?.rotulo}.`
              )}
              target="_blank"
              rel="noreferrer"
              className={classesBotao('secundario', 'sm')}
            >
              <MessageCircle size={16} aria-hidden="true" />
              Falar no WhatsApp agora
            </a>
          </div>

          <ul className="list-disc pl-5 text-sm text-ink-muted space-y-1">
            <li>A cobrança recorrente será interrompida imediatamente.</li>
            <li>
              {acessoAte
                ? `Seu acesso continua normalmente até ${acessoAte}.`
                : 'Se o período de teste ainda estiver aberto, a assinatura será encerrada ao final.'}
            </li>
            <li>Nosso time receberá seu relato agora por e-mail para acompanhar seu caso.</li>
          </ul>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button variante="fantasma" onClick={() => setEtapa(2)}>
              Voltar
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button onClick={resetarEFechar}>
                Manter assinatura ativa
              </Button>
              <Button variante="secundario" onClick={() => setEtapa(4)}>
                Continuar mesmo assim
              </Button>
            </div>
          </div>
        </div>
      )}

      {etapa === 4 && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-danger/10 p-4 text-sm text-danger">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Última confirmação</p>
              <p>
                Para encerrar a recorrência do plano <strong>{nomePlano}</strong>, digite <strong>CANCELAR</strong> no campo abaixo.
              </p>
            </div>
          </div>

          <Field rotulo="Digite CANCELAR para confirmar">
            <input
              type="text"
              value={confirmacaoTexto}
              onChange={(e) => setConfirmacaoTexto(e.target.value)}
              placeholder="CANCELAR"
              autoComplete="off"
            />
          </Field>

          {erro && (
            <p role="alert" className="text-sm font-medium text-danger">
              {erro}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button variante="fantasma" onClick={() => setEtapa(3)} disabled={enviando}>
              Voltar
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variante="secundario" onClick={resetarEFechar} disabled={enviando}>
                Desistir e manter plano
              </Button>
              <Button
                variante="perigo"
                carregando={enviando}
                disabled={confirmacaoTexto.trim().toUpperCase() !== 'CANCELAR'}
                onClick={handleConfirmar}
              >
                {enviando ? 'Cancelando…' : 'Confirmar cancelamento definitivo'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Folha>
  );
}
