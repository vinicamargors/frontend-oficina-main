import { CLASSE_CAMPO, Field } from './ui';

/**
 * Exibido automaticamente apenas quando o documento digitado é CNPJ (14 dígitos).
 * CPF assume padrão 9 (não contribuinte) sem exibir campos extras.
 */
export function CampoContribuinteIcms({
  cpfCnpj,
  indicadorIe,
  onChangeIndicadorIe,
  inscricaoEstadual,
  onChangeInscricaoEstadual,
  ieObrigatoria = false,
}: {
  cpfCnpj: string;
  indicadorIe: 1 | 9;
  onChangeIndicadorIe: (valor: 1 | 9) => void;
  inscricaoEstadual: string;
  onChangeInscricaoEstadual: (valor: string) => void;
  ieObrigatoria?: boolean;
}) {
  const digitosDoc = cpfCnpj.replace(/\D/g, '');
  if (digitosDoc.length !== 14) return null;

  const ehContribuinte = indicadorIe === 1;

  return (
    <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-ink">Contribuinte ICMS?</span>
        <div role="group" aria-label="Contribuinte ICMS" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={!ehContribuinte}
            onClick={() => {
              onChangeIndicadorIe(9);
              onChangeInscricaoEstadual('');
            }}
            className={`min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer ${
              !ehContribuinte
                ? 'border-brand bg-brand/15 text-ink'
                : 'border-line-strong bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            Não
          </button>
          <button
            type="button"
            aria-pressed={ehContribuinte}
            onClick={() => onChangeIndicadorIe(1)}
            className={`min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer ${
              ehContribuinte
                ? 'border-brand bg-brand/15 text-ink'
                : 'border-line-strong bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            Sim
          </button>
        </div>
      </div>

      {ehContribuinte && (
        <Field rotulo={ieObrigatoria ? 'Inscrição Estadual (IE) *' : 'Inscrição Estadual (IE)'}>
          <input
            type="text"
            inputMode="numeric"
            required={ieObrigatoria}
            value={inscricaoEstadual}
            onChange={(e) => onChangeInscricaoEstadual(e.target.value)}
            placeholder="Ex: 110042490114"
            className={CLASSE_CAMPO}
          />
        </Field>
      )}
    </div>
  );
}
