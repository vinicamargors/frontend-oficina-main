import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  FileKey2,
  Link2,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/client';
import { digitosCep, formatarCep, useBuscaCepAutomatica } from '../lib/cep';
import { formatData, linkWhatsApp } from '../lib/format';
import type { FiscalConfig } from '../types';
import { CampoCertificadoPfx } from './CampoCertificadoPfx';
import { Badge, Button, CLASSE_CAMPO, Field, Panel, Skeleton, classesBotao } from './ui';

export function SecaoFiscalOficina({ empresaId, podeEditar = true }: { empresaId: string; podeEditar?: boolean }) {

  const [cfg, setCfg] = useState<FiscalConfig | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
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
  const [aliquota, setAliquota] = useState('');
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
      (msg) => setErro(msg)
    );
  }, [buscarSeCompleto]);

  const preencherCampos = useCallback(
    (d: FiscalConfig) => {
      const cepFmt = formatarCep(d.cep || '');
      setIe(d.inscricao_estadual || '');
      setIm(d.inscricao_municipal || '');
      setRegime(d.regime_tributario || 1);
      setAmbiente(d.fiscal_ambiente || 'HOMOLOGACAO');
      setAliquota(d.aliquota_simples != null ? String(d.aliquota_simples) : '');
      setCep(cepFmt);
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

      if (digitosCep(cepFmt).length === 8 && (!d.cidade_ibge || !d.logradouro || !d.bairro || !d.uf)) {
        preencherEnderecoCep(cepFmt);
      } else {
        marcarCepResolvido(cepFmt);
      }
    },
    [marcarCepResolvido, preencherEnderecoCep]
  );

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
  }, [empresaId, preencherCampos]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const handleCepChange = (valor: string) => {
    const formatado = formatarCep(valor);
    setCep(formatado);
    setErro(null);
    if (digitosCep(formatado).length === 8) {
      preencherEnderecoCep(formatado);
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
        ...(aliquota.trim() ? { aliquota_simples: Number(aliquota.replace(',', '.')) } : {}),
        cep: digitosCep(cep),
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

  const mostrarEndereco =
    digitosCep(cep).length === 8 || Boolean(logradouro.trim() || bairro.trim() || uf.trim() || numero.trim());

  const textoWhatsappContador = linkContador
    ? [
        `Olá! Para ativarmos a emissão de NF-e e NFS-e da *${cfg?.nome_fantasia || 'oficina'}* no Mecanify, pode preencher os dados fiscais e enviar o certificado e-CNPJ A1 por este link seguro?`,
        `Não precisa de login ou senha (link válido por 7 dias): ${linkContador}`,
      ].join('\n\n')
    : '';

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

      {/* SEÇÃO 1: CERTIFICADO A1 */}
      <Panel as="section" espaco="lg" className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <div className="mb-5 lg:mb-0">
          <h2 className="text-base font-semibold text-ink text-balance">Certificado digital A1</h2>
          <p className="mt-1 text-sm text-ink-muted text-pretty">
            Obrigatório para assinar suas NF-e e NFS-e com segurança diretamente pela SEFAZ.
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
                    : 'Envie o arquivo .pfx ou .p12 da sua certificadora.'}
                </p>
              </div>
            </div>
            <Badge tom={cfg?.pronto_para_emitir ? 'sucesso' : 'alerta'}>
              {cfg?.pronto_para_emitir ? 'Pronto para emitir' : 'Onboarding pendente'}
            </Badge>
          </div>

          {podeEditar && (
            <form onSubmit={enviarCertificado} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_14rem] xl:items-start">
                <Field rotulo="Arquivo do certificado (.pfx ou .p12)">
                  <CampoCertificadoPfx arquivo={arquivoPfx} aoSelecionar={setArquivoPfx} />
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
              </div>
              <div className="flex justify-end">
                <Button type="submit" icone={Upload} carregando={enviandoPfx}>
                  Enviar certificado A1
                </Button>
              </div>
            </form>
          )}
        </div>
      </Panel>

      {/* SEÇÃO 2: COMPARTILHAMENTO DEDICADO PARA CONTADOR */}
      {podeEditar && (
        <Panel as="section" espaco="lg" className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
          <div className="mb-5 lg:mb-0">
            <h2 className="text-base font-semibold text-ink text-balance">Compartilhar com o contador</h2>
            <p className="mt-1 text-sm text-ink-muted text-pretty">
              Não sabe sua IE, regime tributário ou prefere que a contabilidade suba o certificado? Mande este acesso exclusivo.
            </p>
          </div>

          <div className="rounded-2xl border border-brand/30 bg-brand/5 p-5 space-y-4">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand-ink" aria-hidden="true">
                <UserCheck size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-ink">
                  Deixe seu contador configurar a parte fiscal sem entrar no sistema
                </h3>
                <p className="mt-1 text-sm text-ink-muted text-pretty">
                  O link abre uma tela exclusiva e criptografada (válida por <strong>7 dias</strong>), sem usuário nem senha do seu painel.
                </p>
              </div>
            </div>

            <ul className="grid grid-cols-1 gap-2 text-xs text-ink-muted sm:grid-cols-3">
              <li className="rounded-xl bg-surface px-3 py-2.5">
                <strong className="block text-ink">Inscrições e Regime</strong>
                Preenche IE, IM e enquadramento tributário correto.
              </li>
              <li className="rounded-xl bg-surface px-3 py-2.5">
                <strong className="block text-ink">Séries e Numeração</strong>
                Define série e próximo número de NF-e e NFS-e.
              </li>
              <li className="rounded-xl bg-surface px-3 py-2.5">
                <strong className="block text-ink">Certificado A1</strong>
                Envia o arquivo .pfx e valida a senha direto com segurança.
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" icone={Link2} carregando={gerandoLink} onClick={gerarLink}>
                {linkContador ? 'Gerar novo link para contador' : 'Gerar link seguro para contador'}
              </Button>
            </div>

            {linkContador && (
              <div className="rounded-xl bg-surface p-4 space-y-3">
                <p className="text-xs font-medium text-ink">Link seguro gerado (válido por 7 dias):</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input type="text" readOnly value={linkContador} className={`${CLASSE_CAMPO} font-mono text-xs`} />
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button type="button" variante="secundario" icone={copiado ? CheckCircle2 : Copy} onClick={copiarLink}>
                      {copiado ? 'Copiado' : 'Copiar link'}
                    </Button>
                    <a
                      href={linkWhatsApp('', textoWhatsappContador)}
                      target="_blank"
                      rel="noreferrer"
                      className={classesBotao('secundario')}
                    >
                      <MessageCircle size={16} aria-hidden="true" />
                      Enviar no WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* SEÇÃO 3: INSCRIÇÕES E ENDEREÇO FISCAL */}
      <Panel as="section" espaco="lg" className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <div className="mb-5 lg:mb-0">
          <h2 className="text-base font-semibold text-ink text-balance">Inscrições e endereço fiscal</h2>
          <p className="mt-1 text-sm text-ink-muted text-pretty">
            Dados aproveitados do cadastro da oficina e exigidos pela SEFAZ e NFS-e Nacional.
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

          {regime !== 3 && (
            <Field rotulo="Alíquota do Simples (%)" dica="Informada pela contabilidade. Vazio usa 6%. Vale ao cadastrar a empresa na Corvo.">
              <input type="text" inputMode="decimal" value={aliquota} onChange={(e) => setAliquota(e.target.value)} placeholder="6,00" className={CLASSE_CAMPO} disabled={!podeEditar} />
            </Field>
          )}

          <Field rotulo="Ambiente de emissão" dica="Definido pela chave da Corvo configurada no servidor.">
            <input type="text" readOnly value={ambiente === 'PRODUCAO' ? 'Produção (notas oficiais)' : 'Homologação (sem valor fiscal)'} className={CLASSE_CAMPO} />
          </Field>

          <Field
            rotulo="CEP"
            dica={buscandoCep ? 'Consultando CEP…' : 'Digite os 8 dígitos do CEP para buscar e liberar o endereço automaticamente.'}
          >
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                maxLength={9}
                value={cep}
                onChange={(e) => handleCepChange(e.target.value)}
                placeholder="00000-000"
                className={CLASSE_CAMPO}
                disabled={!podeEditar}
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
            </>
          )}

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
