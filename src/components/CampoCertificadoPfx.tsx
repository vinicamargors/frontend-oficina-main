import { useId, useState, type DragEvent } from 'react';
import { CheckCircle2, FileKey2, Upload, X } from 'lucide-react';

export function CampoCertificadoPfx({
  arquivo,
  aoSelecionar,
  disabled = false,
}: {
  arquivo: File | null;
  aoSelecionar: (file: File | null) => void;
  disabled?: boolean;
}) {
  const inputId = useId();
  const [arrastando, setArrastando] = useState(false);

  const aceitarArquivo = (file?: File | null) => {
    if (!file || disabled) return;
    aoSelecionar(file);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setArrastando(false);
    aceitarArquivo(e.dataTransfer.files?.[0] || null);
  };

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={handleDrop}
        className={`flex min-h-24 w-full cursor-pointer items-center gap-3.5 rounded-xl border-2 border-dashed px-4 py-3.5 transition-colors focus-within:ring-2 focus-within:ring-brand ${
          disabled ? 'cursor-not-allowed opacity-60' : ''
        } ${
          arrastando
            ? 'border-brand bg-brand/10'
            : arquivo
              ? 'border-success/50 bg-success/5'
              : 'border-line-strong bg-sunken hover:border-brand/60 hover:bg-muted/60'
        }`}
      >
        <input
          id={inputId}
          type="file"
          accept=".pfx,.p12"
          disabled={disabled}
          onChange={(e) => aceitarArquivo(e.target.files?.[0] || null)}
          className="sr-only"
        />

        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            arquivo ? 'bg-success/15 text-success' : 'bg-muted text-brand-ink'
          }`}
          aria-hidden="true"
        >
          {arquivo ? <CheckCircle2 size={20} /> : <Upload size={20} />}
        </span>

        <div className="min-w-0 flex-1">
          {arquivo ? (
            <>
              <p className="truncate text-sm font-medium text-ink">{arquivo.name}</p>
              <p className="text-xs text-ink-muted tabular-nums">
                {(arquivo.size / 1024).toFixed(1)} KB · Clique para trocar o arquivo
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-ink">Selecionar certificado e-CNPJ A1</p>
              <p className="text-xs text-ink-muted">
                Clique aqui ou arraste seu arquivo <span className="font-mono">.pfx</span> ou{' '}
                <span className="font-mono">.p12</span>
              </p>
            </>
          )}
        </div>

        {arquivo && !disabled ? (
          <button
            type="button"
            aria-label="Remover arquivo selecionado"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              aoSelecionar(null);
            }}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-muted hover:text-ink"
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : (
          <FileKey2 size={18} className="shrink-0 text-ink-subtle" aria-hidden="true" />
        )}
      </label>
    </div>
  );
}
