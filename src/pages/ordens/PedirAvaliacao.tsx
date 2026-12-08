import { useState } from 'react';
import { CheckCircle2, Mail, MessageCircle, Star } from 'lucide-react';
import { api } from '../../api/client';
import { linkWhatsApp } from '../../lib/format';
import { Button, classesBotao } from '../../components/ui';

interface Props {
  empresaId: string;
  osId: string;
  status: string;
  nomeCliente: string;
  telefone: string;
  emailCliente?: string | null;
  nomeOficina: string;
  className?: string;
}

/**
 * OS finalizada ou paga: permite enviar o pedido de avaliação manualmente por WhatsApp ou E-mail (Brevo).
 * Quando enviado manualmente, o backend marca a OS para não disparar o envio automático depois de 24h.
 */
export function PedirAvaliacao({
  empresaId,
  osId,
  status,
  nomeCliente,
  telefone,
  emailCliente,
  nomeOficina,
  className = '',
}: Props) {
  const [urlWpp, setUrlWpp] = useState<string | null>(null);
  const [enviadoEmail, setEnviadoEmail] = useState<string | null>(null);
  const [carregando, setCarregando] = useState<'WHATSAPP' | 'EMAIL' | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  if (status !== 'FINALIZADO' && status !== 'PAGO') return null;

  const temEmail = Boolean((emailCliente || '').trim());

  const gerarWhatsApp = async () => {
    setCarregando('WHATSAPP');
    setErro(null);
    try {
      const { caminho } = await api.enviarAvaliacaoOS(empresaId, osId, { canal: 'WHATSAPP' });
      const texto = [
        `Olá, *${nomeCliente}*! Obrigado por escolher a *${nomeOficina}*.`,
        'Conta pra gente como foi o serviço no seu carro? Leva menos de 1 minuto (link válido por 7 dias):',
        `${window.location.origin}${caminho}`,
      ].join('\n');
      setUrlWpp(linkWhatsApp(telefone, texto));
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível gerar o link de avaliação.');
    } finally {
      setCarregando(null);
    }
  };

  const enviarPorEmail = async () => {
    setCarregando('EMAIL');
    setErro(null);
    try {
      const res = await api.enviarAvaliacaoOS(empresaId, osId, {
        canal: 'EMAIL',
        email_destino: emailCliente?.trim() || null,
      });
      setEnviadoEmail(res.mensagem);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível enviar o e-mail de avaliação.');
    } finally {
      setCarregando(null);
    }
  };

  return (
    <>
      {urlWpp ? (
        <a href={urlWpp} target="_blank" rel="noreferrer" className={`${classesBotao('secundario')} ${className}`}>
          <MessageCircle size={16} aria-hidden="true" />
          Enviar no WhatsApp
        </a>
      ) : (
        <Button
          variante="secundario"
          icone={Star}
          carregando={carregando === 'WHATSAPP'}
          onClick={gerarWhatsApp}
          className={className}
        >
          Pedir no WhatsApp
        </Button>
      )}
      {temEmail && !enviadoEmail && (
        <Button
          variante="secundario"
          icone={Mail}
          carregando={carregando === 'EMAIL'}
          onClick={enviarPorEmail}
          className={className}
        >
          Enviar por e-mail
        </Button>
      )}
      {enviadoEmail && (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-success ${className}`}>
          <CheckCircle2 size={14} aria-hidden="true" />
          E-mail enviado
        </span>
      )}
      {erro && (
        <p role="alert" className="basis-full text-sm font-medium text-danger">
          {erro}
        </p>
      )}
    </>
  );
}
