import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileKey2, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import { digitosCep, formatarCep, useBuscaCepAutomatica } from '../lib/cep';
import type { FiscalConfig } from '../types';
import { CampoCertificadoPfx } from '../components/CampoCertificadoPfx';
import { Button, CLASSE_CAMPO, Field, Logo, Panel } from '../components/ui';

function lerArquivoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo .pfx.'));
    reader.readAsDataURL(file);
  });
}

export function ContadorPublico({ token }: { token: string }) {
  const [info, setInfo] = useState<FiscalConfig | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  const [ie, setIe] = useState('');
  const [im, setIm] = useState('');
  const [regime, setRegime] = useState(1);
  const [cep, setCep] = useState('');
  const [logradouro, setLogradouro] = useState('');
  const [numero, setNumero] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidadeIbge, setCidadeIbge] = useState('');
  const [uf, setUf] = useState('');
  const [serieNfe, setSerieNfe] = useState('1');
  const [proxNfe, setProxNfe] = useState('1');
  const [serieNfse, setSerieNfse] = useState('1');
  const [proxNfse, setProxNfse] = useState('1');
  const [arquivoPfx, setArquivoPfx] = useState<File | null>(null);
  const [senhaPfx, setSenhaPfx] = useState('');

  const { buscandoCep, buscarSeCompleto, marcarCepResolvido } = useBuscaCepAutomatica();

  const preencherEnderecoCep = useCallback((cepValor: string) => {
    void buscarSeCompleto(
      cepValor,
      (d) => {
        setLogradouro((prev) => d.logradouro || prev);
        setBairro((prev) => d.bairro || prev);
        setUf((d.uf || '').toUpperCase());
        setCidadeIbge(d.ibge || '');
      },
      (msg) => setErroEnvio(msg)
    );
  }, [buscarSeCompleto]);

  useEffect(() => {
    setCarregando(true);
    api
      .obterContadorPublico(token)
      .then((d) => {
        const cepFmt = formatarCep(d.cep || '');
        setInfo(d);
        setIe(d.inscricao_estadual || '');
        setIm(d.inscricao_municipal || '');
        setRegime(d.regime_tributario || 1);
        setCep(cepFmt);
        setLogradouro(d.logradouro || '');
        setNumero(d.numero_endereco || '');
        setBairro(d.bairro || '');
        setCidadeIbge(d.cidade_ibge || '');
        setUf(d.uf || '');
        setSerieNfe(String(d.serie_nfe || 1));
        setProxNfe(String(d.proximo_numero_nfe || 1));
        setSerieNfse(d.serie_nfse || '1');
        setProxNfse(String(d.proximo_numero_nfse || 1));

        if (digitosCep(cepFmt).length === 8 && (!d.cidade_ibge || !d.logradouro || !d.bairro || !d.uf)) {
          preencherEnderecoCep(cepFmt);
        } else {
          marcarCepResolvido(cepFmt);
        }
      })
      .catch((e) => setErroLink((e as Error).message || 'Link do contador inválido ou expirado.'))
      .finally(() => setCarregando(false));
  }, [token, marcarCepResolvido, preencherEnderecoCep]);

  const handleCepChange = (valor: string) => {
    const formatado = formatarCep(valor);
    setCep(formatado);
    setErroEnvio(null);
    if (digitosCep(formatado).length === 8) {
      preencherEnderecoCep(formatado);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setErroEnvio(null);
    try {
      let b64: string | null = null;
      if (arquivoPfx) b64 = await lerArquivoBase64(arquivoPfx);
      await api.salvarContadorPublico(token, {
        inscricao_estadual: ie.trim(),
        inscricao_municipal: im.trim(),
        regime_tributario: Number(regime),
        cep: digitosCep(cep),
        logradouro: logradouro.trim(),
        numero_endereco: numero.trim(),
        bairro: bairro.trim(),
        cidade_ibge: cidadeIbge.trim(),
        uf: uf.trim().toUpperCase(),
        serie_nfe: Math.max(1, Number(serieNfe) || 1),
        proximo_numero_nfe: Math.max(1, Number(proxNfe) || 1),
        serie_nfse: serieNfse.trim() || '1',
        proximo_numero_nfse: Math.max(1, Number(proxNfse) || 1),
        ...(b64 ? { certificado_pfx_base64: b64, certificado_senha: senhaPfx } : {}),
      });
      setEnviado(true);
    } catch (e) {
      setErroEnvio((e as Error).message || 'Erro ao salvar os dados fiscais.');
    } finally {
      setSalvando(false);
    }
  };

  const mostrarEndereco =
    digitosCep(cep).length === 8 || Boolean(logradouro.trim() || bairro.trim() || uf.trim() || numero.trim());

  return (
    <main className="flex min-h-dvh flex-col items-center bg-canvas px-4 py-8 text-ink sm:justify-center">
      <Logo tamanho={32} className="mb-6" />
      <Panel espaco="lg" className="w-full max-w-xl space-y-5">
        {carregando ? (
          <p role="status" className="text-center text-sm text-ink-muted">
            Carregando dados fiscais da oficina…
          </p>
        ) : erroLink ? (
          <div className="space-y-2 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
            <h1 className="text-lg font-semibold text-ink">Link indisponível</h1>
            <p role="alert" className="text-sm text-ink-muted">
              {erroLink}
            </p>
          </div>
        ) : enviado ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-ink">Configuração fiscal concluída</h1>
            <p className="text-sm text-ink-muted text-pretty">
              Os dados fiscais e o certificado de <strong>{info?.nome_fantasia}</strong> foram atualizados no Mecanify. Você já pode fechar esta janela.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h1 className="text-xl font-semibold text-ink">Configuração fiscal para o contador</h1>
              <p className="mt-1 text-sm text-ink-muted">
                Oficina: <strong>{info?.razao_social || info?.nome_fantasia}</strong> ({info?.cnpj || 'CNPJ não informado'})
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field rotulo="Inscrição Estadual (IE)">
                <input type="text" value={ie} onChange={(e) => setIe(e.target.value)} className={CLASSE_CAMPO} />
              </Field>
              <Field rotulo="Inscrição Municipal (IM)">
                <input type="text" value={im} onChange={(e) => setIm(e.target.value)} className={CLASSE_CAMPO} />
              </Field>
              <Field rotulo="Regime tributário">
                <select value={regime} onChange={(e) => setRegime(Number(e.target.value))} className={CLASSE_CAMPO}>
                  <option value={1}>Simples Nacional (ME/EPP)</option>
                  <option value={2}>Simples Nacional — Excesso</option>
                  <option value={3}>Regime Normal</option>
                </select>
              </Field>
              <Field rotulo="CEP" dica={buscandoCep ? 'Consultando CEP…' : 'Busca automática ao digitar os 8 dígitos.'}>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={9}
                    value={cep}
                    onChange={(e) => handleCepChange(e.target.value)}
                    placeholder="00000-000"
                    className={CLASSE_CAMPO}
                  />
                  {buscandoCep && (
                    <Loader2
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-ink-muted"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </Field>

              {mostrarEndereco && (
                <>
                  <Field rotulo="Logradouro">
                    <input type="text" value={logradouro} onChange={(e) => setLogradouro(e.target.value)} className={CLASSE_CAMPO} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field rotulo="Número">
                      <input type="text" value={numero} onChange={(e) => setNumero(e.target.value)} className={CLASSE_CAMPO} />
                    </Field>
                    <Field rotulo="UF">
                      <input type="text" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} className={CLASSE_CAMPO} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field rotulo="Bairro">
                      <input type="text" value={bairro} onChange={(e) => setBairro(e.target.value)} className={CLASSE_CAMPO} />
                    </Field>
                  </div>
                </>
              )}

              <Field rotulo="Série / Próxima NF-e">
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min={1} value={serieNfe} onChange={(e) => setSerieNfe(e.target.value)} className={CLASSE_CAMPO} />
                  <input type="number" min={1} value={proxNfe} onChange={(e) => setProxNfe(e.target.value)} className={CLASSE_CAMPO} />
                </div>
              </Field>
              <Field rotulo="Série / Próxima NFS-e">
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={serieNfse} onChange={(e) => setSerieNfse(e.target.value)} className={CLASSE_CAMPO} />
                  <input type="number" min={1} value={proxNfse} onChange={(e) => setProxNfse(e.target.value)} className={CLASSE_CAMPO} />
                </div>
              </Field>
              <div className="sm:col-span-2">
                <Field rotulo="Certificado e-CNPJ A1 (.pfx / .p12)">
                  <CampoCertificadoPfx arquivo={arquivoPfx} aoSelecionar={setArquivoPfx} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field rotulo="Senha do certificado">
                  <input type="password" value={senhaPfx} onChange={(e) => setSenhaPfx(e.target.value)} placeholder="Digite a senha do .pfx" className={CLASSE_CAMPO} />
                </Field>
              </div>
            </div>

            {erroEnvio && (
              <p role="alert" className="text-sm font-medium text-danger">
                {erroEnvio}
              </p>
            )}

            <Button type="submit" icone={FileKey2} carregando={salvando} className="w-full">
              Salvar configuração fiscal
            </Button>
          </form>
        )}
      </Panel>
    </main>
  );
}
