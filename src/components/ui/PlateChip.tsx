export function normalizarPlaca(placa: string): string {
  return placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 7);
}

export function validarPlaca(placa: string): boolean {
  const limpa = placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(limpa);
}

/** Mercosul: letra na 5ª posição (FUK2F55). Antiga (cinza): 4 números (DOS2455). O banco guarda sempre sem hífen. */
export function tipoPlaca(placa: string): 'mercosul' | 'antiga' | null {
  const p = placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(p)) return 'mercosul';
  if (/^[A-Z]{3}\d{4}$/.test(p)) return 'antiga';
  return null;
}

/** Máscara de tela: só a placa antiga leva hífen. */
export function formatarPlaca(placa: string): string {
  const p = normalizarPlaca(placa);
  return tipoPlaca(p) === 'antiga' ? `${p.slice(0, 3)}-${p.slice(3)}` : p || placa;
}

// Única exceção de cor fixa da interface: a placa é idêntica nos dois temas.
export function PlateChip({ placa }: { placa: string }) {
  const antiga = tipoPlaca(placa) === 'antiga';
  const texto = tipoPlaca(placa) ? formatarPlaca(placa) : placa;
  return (
    <span
      className={`inline-flex shrink-0 flex-col overflow-hidden rounded-[4px] border align-middle ${
        antiga ? 'border-[#6B7280]/60 bg-[#D9DCE0]' : 'border-[#1D4ED8]/30 bg-[#FFFFFF]'
      }`}
      role="img"
      aria-label={`Placa ${texto}`}
    >
      {!antiga && <span className="h-1 bg-[#1D4ED8]" aria-hidden="true" />}
      <span
        className={`whitespace-nowrap px-1.5 font-mono text-sm font-semibold uppercase leading-tight tracking-wide text-[#111111] ${
          antiga ? 'py-[3px]' : 'py-0.5'
        }`}
      >
        {texto}
      </span>
    </span>
  );
}
