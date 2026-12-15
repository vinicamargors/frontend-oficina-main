import { CircleAlert, TriangleAlert } from 'lucide-react';

/** Pílula "Atenção"/"Atrasado" para OS paradas na etapa por tempo demais (Orçamento ou Aguardando peça; texto, não só cor). */
export function MarcaAtraso({ nivel, dias }: { nivel: 'atencao' | 'atrasado'; dias?: number }) {
  const atrasado = nivel === 'atrasado';
  const Icone = atrasado ? CircleAlert : TriangleAlert;
  return (
    <span
      title={dias === undefined ? undefined : `Parada há ${dias} ${dias === 1 ? 'dia' : 'dias'} nesta etapa`}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
        atrasado ? 'bg-danger/15 text-danger' : 'bg-warning/15 text-warning'
      }`}
    >
      <Icone size={12} aria-hidden="true" />
      {atrasado ? 'Atrasado' : 'Atenção'}
    </span>
  );
}
