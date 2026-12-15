import { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodePixProps {
  payload: string;
  rotulo?: string;
  tamanho?: number;
  className?: string;
}

export function QrCodePix({ payload, rotulo = 'QR Code PIX para pagamento', tamanho = 132, className = '' }: QrCodePixProps) {
  const qr = useMemo(() => {
    if (!payload) return null;
    try {
      const code = QRCode.create(payload, { errorCorrectionLevel: 'M' });
      const { size, data } = code.modules;
      const cmds: string[] = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (data[y * size + x]) {
            cmds.push(`M${x} ${y}h1v1h-1z`);
          }
        }
      }
      return { size, path: cmds.join('') };
    } catch {
      return null;
    }
  }, [payload]);

  if (!qr) return null;

  return (
    <div
      className={`inline-flex items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-2 text-black ${className}`}
      style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
    >
      <svg
        width={tamanho}
        height={tamanho}
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={rotulo}
      >
        <path d={qr.path} fill="currentColor" />
      </svg>
    </div>
  );
}
