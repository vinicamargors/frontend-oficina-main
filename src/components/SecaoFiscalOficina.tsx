import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  FileKey2,
  Link2,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import { formatData } from '../lib/format';
import type { FiscalConfig } from '../types';
import { Badge, Button, CLASSE_CAMPO, Field, Panel, Skeleton } from './ui';

export function SecaoFiscalOficina({ empresaId, podeEditar = true }: { empresaId: string; podeEditar?: boolean }) {
  const [cfg, setCfg] = useState<FiscalConfig | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [enviandoPfx, setEnviandoPfx] = useState(false);
  const [gerandoLink, setGerandoLink] = useState(false);
  const [linkContador, setLinkContador] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const [ie, setIe] = useState('');
  const [im, setIm] = useState('');
  const [regime, setRegime] = useState(1);
  const [ambiente, setAmbiente] = useState<'HOMOLOGACAO' | 'PRODUCAO'>('HOMOLOGACAO');
  const [cep, setCep] = useState('');
  const [logradouro, setLogradouro] = useState('');
  const [numero, setNumero] = useState('');
  const [complemento, setComplemento] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidadeIbge, setCidadeIbge] = useState('');
  const [uf, setUf] = useState('');
  const [serieNfe, setSerieNfe] = useState('1');
  const [proxNfe, setProxNfe] = useState('1');
  const [serieNfse, setSerieNfse] = useState('1');
  const [proxNfse, setProxNfse] = useState('1');

  const [arquivoPfx, setArquivoPfx] = useState<File | null>(null);
  const [senhaPfx, setSenhaPfx] = useState('');

  const preencherCampos = (d: FiscalConfig) => {
    setIe(d.inscricao_estadual || '');
    setIm(d.inscricao_municipal || '');
    setRegime(d.regime_tributario || 1);
    setAmbiente(d.fiscal_ambiente || 'HOMOLOGACAO');
    setCep(d.cep || '');
    setLogradouro(d.logradouro || '');
    setNumero(d.numero_endereco || '');
    setComplemento(d.complemento || '');
    setBairro(d.bairro || '');
    setCidadeIbge(d.cidade_ibge || '');
    setUf(d.uf || '');
    setSerieNfe(String(d.serie_nfe || 1));
    setProxNfe(String(d.proximo_numero_nfe || 1));
    setSerieNfse(d.serie_nfse || '1');
    setProxNfse(String(d.proximo_numero_nfse || 1));
  };

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const dados = await api.obterConfigFiscal(empresaId);
      setCfg(dados);
      preencherCampos(dados);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível carregar as configurações fiscais.');
    } finally {
      setCarregando(false);
    }
  }, [empresaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const consultarCep = async () => {
    setBuscandoCep(true);
    setErro(null);
    try {
      const d = await api.buscarViaCep(cep);
      setLogradouro(d.logradouro || logradouro);
      setBairro(d.bairro || bairro);
      setUf((d.uf || '').toUpperCase());
      setCidadeIbge(d.ibge || '');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBuscandoCep(false);
    }
  };

  const salvarDados = async (e: FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    setSucesso(null);
    try {
      const atualizado = await api.atualizarConfigFiscal(empresaId, {
        inscricao_estadual: ie.trim(),
        inscricao_municipal: im.trim(),
        regime_tributario: Number(regime),
        fiscal_ambiente: ambiente,
        cep: cep.trim(),
        logradouro: logradouro.trim(),
        numero_endereco: numero.trim(),
        complemento: complemento.trim(),
        bairro: bairro.trim(),
        cidade_ibge: cidadeIbge.trim(),
        uf: uf.trim().toUpperCase(),
        serie_nfe: Math.max(1, Number(serieNfe) || 1),
        proximo_numero_nfe: Math.max(1, Number(proxNfe) || 1),
        serie_nfse: serieNfse.trim() || '1',
        proximo_numero_nfse: Math.max(1, Number(proxNfse) || 1),
      });
      setCfg(atualizado);
      preencherCampos(atualizado);
      setSucesso('Configurações fiscais salvas com sucesso.');
    } catch (e) {
      setErro((e as Error).message || 'Erro ao salvar configurações fiscais.');
    } finally {
      setSalvando(false);
    }
  };

  const enviarCertificado = async (e: FormEvent) => {
    e.preventDefault();
    if (!arquivoPfx) {
      setErro('Selecione o arquivo .pfx ou .p12 do certificado digital e-CNPJ A1.');
      return;
    }
    setEnviandoPfx(true);
    setErro(null);
    setSucesso(null);
    try {
      const res = await api.enviarCertificadoA1(empresaId, arquivoPfx, senhaPfx);
      setSucesso(res.mensagem);
      setArquivoPfx(null);
      setSenhaPfx('');
      await carregar();
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível validar o certificado A1.');
    } finally {
      setEnviandoPfx(false);
    }
  };

  const gerarLink = async () => {
    setGerandoLink(true);
    setErro(null);
    try {
      const res = await api.gerarLinkContador(empresaId);
      setLinkContador(`${window.location.origin}${res.caminho}`);
      setCopiado(false);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível gerar o link do contador.');
    } finally {
      setGerandoLink(false);
    }
  };

  const copiarLink = async () => {
    if (!linkContador) return;
    await navigator.clipboard.writeText(linkContador);
    setCopiado(true);
  };

  if (carregando) {
    return (
      <Panel espaco="lg" className="space-y-4">
        <Skeleton className="h-6 w-52" />
        <Skeleton className="h-24 w-full" />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      {erro && (
        <div role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          {erro}
        </div>
      )}
      {sucesso && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{sucesso}</span>
        </div>
      )}

      <Panel as="section" espaco="lg" className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <div className="mb-5 lg:mb-0">
          <h2 className="text-base font-semibold text-ink text-balance">Certificado A1 e contador</h2>
          <p className="mt-1 text-sm text-ink-muted text-pretty">
            Envie seu e-CNPJ A1 (.pfx) ou mande um link temporário para seu contador preencher tudo.
          </p>
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sunken px-4 py-3">
            <div className="flex items-center gap-3">
              <ShieldCheck size={20} className={cfg?.certificado_ativo ? 'text-success' : 'text-warning'} aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-ink">
                  {cfg?.certificado_ativo ? 'Certificado A1 ativo' : 'Certificado A1 pendente'}
                </p>
                <p className="text-xs text-ink-muted">
                  {cfg?.certificado_ativo
                    ? `${cfg.certificado_titular || 'e-CNPJ'} · Validade: ${cfg.certificado_validade ? formatData(cfg.certificado_validade) : 'Verificada'}`
                    : 'Necessário para emitir NF-e (peças) e NFS-e (serviços).'}
                </p>
              </div>
            </div>
            <Badge tom={cfg?.pronto_para_emitir ? 'sucesso' : 'alerta'}>
              {cfg?.pronto_para_emitir ? 'Pronto para emitir' : 'Onboarding pendente'}
            </Badge>
          </div>

          {podeEditar && (
            <form onSubmit={enviarCertificado} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field rotulo="Arquivo do certificado (.pfx ou .p12)">
                <input
                  type="file"
                  accept=".pfx,.p12"
                  onChange={(e) => setArquivoPfx(e.target.files?.[0] || null)}
                  className={`${CLASSE_CAMPO} py-2`}
                />
              </Field>
              <Field rotulo="Senha do certificado">
                <input
                  type="password"
                  value={senhaPfx}
                  onChange={(e) => setSenhaPfx(e.target.value)}
                  placeholder="Digite a senha do .pfx"
                  className={CLASSE_CAMPO}
                />
              </Field>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                <Button type="submit" icone={Upload} carregando={enviandoPfx}>
                  Enviar certificado A1
                </Button>
                <Button type="button" variante="secundario" icone={Link2} carregando={gerandoLink} onClick={gerarLink}>
                  Enviar link para meu contador preencher
                </Button>
              </div>
            </form>
          )}

          {linkContador && (
            <div className="rounded-xl bg-sunken p-4 space-y-2">
              <p className="text-xs font-medium text-ink">Link seguro para o contador (válido por 7 dias):</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input type="text" readOnly value={linkContador} className={`${CLASSE_CAMPO} font-mono text-xs`} />
                <Button type="button" variante="secundario" icone={copiado ? CheckCircle2 : Copy} onClick={copiarLink}>
                  {copiado ? 'Copiado' : 'Copiar link'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Panel>

      <Panel as="section" espaco="lg" className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <div className="mb-5 lg:mb-0">
          <h2 className="text-base font-semibold text-ink text-balance">Inscrições e endereço fiscal</h2>
          <p className="mt-1 text-sm text-ink-muted text-pretty">
            Dados obrigatórios para a SEFAZ (peças) e Padrão Nacional de NFS-e (serviços 14.01).
          </p>
        </div>

        <form onSubmit={salvarDados} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field rotulo="Inscrição Estadual (IE)">
            <input type="text" value={ie} onChange={(e) => setIe(e.target.value)} placeholder="Ex: 110042490114" className={CLASSE_CAMPO} disabled={!podeEditar} />
          </Field>
          <Field rotulo="Inscrição Municipal (IM)">
            <input type="text" value={im} onChange={(e) => setIm(e.target.value)} placeholder="Opcional em algumas cidades" className={CLASSE_CAMPO} disabled={!podeEditar} />
          </Field>
          <Field rotulo="Regime tributário">
            <select value={regime} onChange={(e) => setRegime(Number(e.target.value))} className={CLASSE_CAMPO} disabled={!podeEditar}>
              <option value={1}>Simples Nacional (ME / EPP)</option>
              <option value={2}>Simples Nacional — Excesso de sublimite</option>
              <option value={3}>Regime Normal (Lucro Presumido / Real)</option>
            </select>
          </Field>
          <Field rotulo="Ambiente de emissão">
            <select value={ambiente} onChange={(e) => setAmbiente(e.target.value as 'HOMOLOGACAO' | 'PRODUCAO')} className={CLASSE_CAMPO} disabled={!podeEditar}>
              <option value="HOMOLOGACAO">Homologação (testes sem valor fiscal)</option>
              <option value="PRODUCAO">Produção (notas oficiais SEFAZ/Prefeitura)</option>
            </select>
          </Field>

          <Field rotulo="CEP">
            <div className="flex gap-2">
              <input type="text" value={cep} onChange={(e) => setCep(e.target.value)} placeholder="00000-000" className={CLASSE_CAMPO} disabled={!podeEditar} />
              {podeEditar && (
                <Button type="button" variante="secundario" icone={Search} carregando={buscandoCep} onClick={consultarCep}>
                  Buscar
                </Button>
              )}
            </div>
          </Field>
          <Field rotulo="Código IBGE do município">
            <input type="text" value={cidadeIbge} onChange={(e) => setCidadeIbge(e.target.value)} placeholder="Preenchido pelo CEP (7 dígitos)" className={CLASSE_CAMPO} disabled={!podeEditar} />
          </Field>
          <Field rotulo="Logradouro">
            <input type="text" value={logradouro} onChange={(e) => setLogradouro(e.target.value)} className={CLASSE_CAMPO} disabled={!podeEditar} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field rotulo="Número">
              <input type="text" value={numero} onChange={(e) => setNumero(e.target.value)} className={CLASSE_CAMPO} disabled={!podeEditar} />
            </Field>
            <Field rotulo="UF">
              <input type="text" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} className={CLASSE_CAMPO} disabled={!podeEditar} />
            </Field>
          </div>
          <Field rotulo="Bairro">
            <input type="text" value={bairro} onChange={(e) => setBairro(e.target.value)} className={CLASSE_CAMPO} disabled={!podeEditar} />
          </Field>
          <Field rotulo="Complemento">
            <input type="text" value={complemento} onChange={(e) => setComplemento(e.target.value)} className={CLASSE_CAMPO} disabled={!podeEditar} />
          </Field>

          <Field rotulo="Série / Próxima NF-e">
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min={1} value={serieNfe} onChange={(e) => setSerieNfe(e.target.value)} placeholder="Série" className={CLASSE_CAMPO} disabled={!podeEditar} />
              <input type="number" min={1} value={proxNfe} onChange={(e) => setProxNfe(e.target.value)} placeholder="Próximo nº" className={CLASSE_CAMPO} disabled={!podeEditar} />
            </div>
          </Field>
          <Field rotulo="Série / Próxima NFS-e">
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={serieNfse} onChange={(e) => setSerieNfse(e.target.value)} placeholder="Série" className={CLASSE_CAMPO} disabled={!podeEditar} />
              <input type="number" min={1} value={proxNfse} onChange={(e) => setProxNfse(e.target.value)} placeholder="Próximo nº" className={CLASSE_CAMPO} disabled={!podeEditar} />
            </div>
          </Field>

          {podeEditar && (
            <div className="sm:col-span-2 flex justify-end pt-2">
              <Button type="submit" icone={FileKey2} carregando={salvando}>
                Salvar dados fiscais
              </Button>
            </div>
          )}
        </form>
      </Panel>
    </div>
  );
}
