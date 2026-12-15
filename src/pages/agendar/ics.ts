export interface DadosIcs {
  titulo: string;
  /** ISO com fuso (o que a API devolve). */
  inicio: string;
  fim: string;
  local?: string;
  descricao?: string;
}

const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Arquivo .ics de um compromisso (DTSTART/DTEND em UTC), para o cliente adicionar ao calendário do celular. */
export function gerarIcs({ titulo, inicio, fim, local, descricao }: DadosIcs): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mecanify//Agenda//PT-BR',
    'BEGIN:VEVENT',
    `UID:${utc(inicio)}-${utc(fim)}@mecanify`,
    `DTSTAMP:${utc(new Date().toISOString())}`,
    `DTSTART:${utc(inicio)}`,
    `DTEND:${utc(fim)}`,
    `SUMMARY:${esc(titulo)}`,
    ...(local ? [`LOCATION:${esc(local)}`] : []),
    ...(descricao ? [`DESCRIPTION:${esc(descricao)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
