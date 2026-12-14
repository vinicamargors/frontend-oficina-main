import type { StatusOS } from '../types';
import { Button, StatusBadge, STATUS_OS } from './ui';
import { Folha } from './Folha';

// ORCAMENTO só é destino a partir de "Orçamento recusado" (matriz de transições).
const tituloDe = (etapa: StatusOS) =>
  etapa === 'ORCAMENTO_RECUSADO' ? 'Recusar este orçamento?' : etapa === 'ORCAMENTO' ? 'Reabrir este orçamento?' : `Mover para ${STATUS_OS[etapa].rotulo}?`;

/** Celular: confirma a troca de etapa da OS para um toque acidental não mudar o status. Pago usa ConfirmarPagamento. */
export function ConfirmarEtapa({
  etapa,
  aoConfirmar,
  aoCancelar,
}: {
  etapa: StatusOS | null;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}) {
  return (
    <Folha aberto={etapa !== null} titulo={etapa ? tituloDe(etapa) : ''} aoCancelar={aoCancelar}>
      {etapa === 'ORCAMENTO_RECUSADO' ? (
        <p className="text-sm text-ink-muted">O que veio do estoque volta para o estoque. Você pode reabrir o orçamento depois.</p>
      ) : etapa === 'ORCAMENTO' ? (
        <p className="text-sm text-ink-muted">As peças do estoque são separadas de novo e os 90 dias do orçamento recomeçam.</p>
      ) : (
        etapa && (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            A ordem passa para <StatusBadge status={etapa} />
          </p>
        )
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="secundario" onClick={aoCancelar}>
          Cancelar
        </Button>
        <Button onClick={aoConfirmar}>Confirmar</Button>
      </div>
    </Folha>
  );
}
