import { useState } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { api } from '../../api/client';
import { Folha } from '../../components/Folha';
import { Button } from '../../components/ui';
import { lerErro } from './erroAgenda';

/** Gera o link da TV (mostrado uma vez só: o banco guarda apenas o hash), copia e abre; ou desliga o link atual. */
export function ModalTV({ empresaId, aberto, aoFechar }: { empresaId: string; aberto: boolean; aoFechar: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const fechar = () => {
    setUrl(null);
    setCopiado(false);
    setMsg(null);
    setErro(null);
    aoFechar();
  };

  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      setCopiado(false); // sem permissão de área de transferência: o link continua visível para copiar à mão
    }
  };

  const executar = async (acao: 'gerar' | 'revogar') => {
    setOcupado(true);
    setErro(null);
    setMsg(null);
    try {
      const r = await api.tvTokenAgenda(empresaId, acao);
      if (acao === 'gerar' && r.url) {
        setUrl(r.url);
        await copiar(r.url);
      } else {
        setUrl(null);
        setMsg('Link da TV desligado. A tela da TV mostra "Link expirado" na próxima atualização.');
      }
    } catch (e) {
      setErro(lerErro(e).mensagem);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Folha aberto={aberto} titulo="Modo TV" aoCancelar={fechar} bloquearFechar={ocupado}>
      <div className="space-y-4">
        <p className="text-sm text-ink-muted text-pretty">
          Mostra o pátio e as chegadas do dia numa TV da oficina, sem login e sem valores. Gerar um link novo desliga o anterior.
        </p>
        {url && (
          <div className="space-y-2">
            <input readOnly aria-label="Link da TV" value={url} onFocus={(e) => e.currentTarget.select()} className="w-full rounded-lg bg-muted px-3 py-2 font-mono text-xs text-ink" />
            <p role="status" className="text-sm text-ink-muted">
              {copiado ? 'Link copiado. Abra-o no navegador da TV.' : 'Copie o link e abra-o no navegador da TV.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" icone={Copy} onClick={() => void copiar(url)}>
                Copiar
              </Button>
              <Button variante="secundario" icone={ExternalLink} onClick={() => window.open(url, '_blank', 'noopener')}>
                Abrir aqui
              </Button>
            </div>
          </div>
        )}
        {msg && (
          <p role="status" className="text-sm text-ink">
            {msg}
          </p>
        )}
        {erro && (
          <p role="alert" className="text-sm text-danger">
            {erro}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button variante="fantasma" className="text-danger hover:text-danger" disabled={ocupado} onClick={() => void executar('revogar')}>
            Desligar link da TV
          </Button>
          <Button carregando={ocupado} onClick={() => void executar('gerar')}>
            {url ? 'Gerar outro link' : 'Gerar link da TV'}
          </Button>
        </div>
      </div>
    </Folha>
  );
}
