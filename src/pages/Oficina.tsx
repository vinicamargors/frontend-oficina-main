import React, { useState, useEffect, useCallback, useId, useRef, type ReactNode } from 'react';
import { api, COR_PRIMARIA_PADRAO, COR_SECUNDARIA_PADRAO } from '../api/client';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileKey2,
  FileSearch,
  MapPin,
  Percent,
  RefreshCw,
} from 'lucide-react';
import { useTourDaPagina } from '../tour/useTourDaPagina';
import { TOUR_OFICINA } from '../tour/passos/oficina';
import { Button, Field, PageHeader, Panel, Tabs, type TabItem } from '../components/ui';
import { FolhaAuditoria } from '../components/FolhaAuditoria';
import { PlanoAssinaturaSecao } from '../components/PlanoAssinaturaSecao';
import { SecaoFiscalOficina } from '../components/SecaoFiscalOficina';
import { AssinaturaDetalhadaResponse, CicloAssinatura } from '../types';

interface OficinaProps {
  empresaId: string;
  /** Avisa o app quando o formulário tem alterações não salvas (para perguntar antes de trocar de tela ou de oficina). */
  onSujoChange?: (sujo: boolean) => void;
  somentePlano?: boolean;
  onAtualizarAssinatura?: (dados: AssinaturaDetalhadaResponse) => void;
  onAbrirCheckout?: (planoSlug: string, ciclo: CicloAssinatura) => void;
}

type AbaOficina = 'cadastro' | 'operacao' | 'folha' | 'fiscal' | 'plano';

const ABAS_OFICINA: TabItem[] = [
  { id: 'cadastro', rotulo: 'Cadastro', icone: Building2 },
  { id: 'operacao', rotulo: 'Operação e PIX', icone: MapPin },
  { id: 'folha', rotulo: 'Folha e comissões', icone: Percent },
  { id: 'fiscal', rotulo: 'Fiscal e certificado', icone: FileKey2 },
  { id: 'plano', rotulo: 'Plano e assinatura', icone: CreditCard },
];

function lerAbaInicial(): AbaOficina {
  const s = new URLSearchParams(window.location.search).get('secao');
  if (s === 'cadastro' || s === 'operacao' || s === 'folha' || s === 'fiscal' || s === 'plano') return s;
  return 'cadastro';
}

// Cada seção: título e uma linha de apoio à esquerda, campos à direita (empilhados no celular).
function Secao({
  titulo,
  apoio,
  carregando,
  campos = 4,
  tour,
  children,
}: {
  tour?: string;
  titulo: string;
  apoio: string;
  carregando: boolean;
  campos?: number;
  children: ReactNode;
}) {
  const idTitulo = useId();
  return (
    <Panel as="section" aria-labelledby={idTitulo} data-tour={tour} espaco="lg" className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <div className="mb-5 lg:mb-0">
        <h2 id={idTitulo} className="text-base font-semibold text-ink text-balance">
          {titulo}
        </h2>
        <p className="mt-1 text-sm text-ink-muted text-pretty">{apoio}</p>
      </div>
      {carregando ? (
        <div role="status" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <span className="sr-only">Carregando</span>
          {Array.from({ length: campos }, (_, i) => (
            <div key={i} aria-hidden="true" className="h-11 rounded-lg bg-muted animate-pulse motion-reduce:animate-none" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
      )}
    </Panel>
  );
}

export function Oficina({
  empresaId,
  onSujoChange,
  somentePlano = false,
  onAtualizarAssinatura,
  onAbrirCheckout,
}: OficinaProps) {
  const [carregando, setCarregando] = useState(true);
  // De qual oficina são os dados no formulário: trocar de oficina (master) volta ao esqueleto/erro, nunca mostra os de outra
  const [empresaDosDados, setEmpresaDosDados] = useState<string | null>(null);
  // Trocou de oficina: esquece já no render (sem esperar o efeito) que havia dados. Em A→B→A com B sem
  // carregar, o formulário ainda guarda o que foi descartado em A e não pode voltar a aparecer nem ser salvo.
  const [empresaVista, setEmpresaVista] = useState(empresaId);
  if (empresaVista !== empresaId) {
    setEmpresaVista(empresaId);
    setEmpresaDosDados(null);
  }
  const jaCarregou = empresaDosDados === empresaId;
  // Só a carga mais recente pode preencher o formulário (uma resposta atrasada de outra oficina é ignorada)
  const cargaAtual = useRef(0);
  const cnpjRef = useRef<HTMLInputElement>(null);
  const cepRef = useRef<HTMLInputElement>(null);
  const enderecoRef = useRef<HTMLInputElement>(null);
  const [salvando, setSalvando] = useState(false);
  const [cepAutocompleteMsg, setCepAutocompleteMsg] = useState<string | null>(null);
  const [auditoriaAberta, setAuditoriaAberta] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<AbaOficina>(lerAbaInicial);
  const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // Erro de carga guardado com a oficina a que se refere (o de uma oficina não aparece na outra)
  const [falhaCarga, setFalhaCarga] = useState<{ empresaId: string; mensagem: string } | null>(null);
  const erroCarga = falhaCarga?.empresaId === empresaId ? falhaCarga.mensagem : null;

  // Form Dados da Oficina
  const [nomeFantasia, setNomeFantasia] = useState('');
  const [razaoSocial, setRazaoSocial] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [inscricaoEstadual, setInscricaoEstadual] = useState('');
  const [telefone, setTelefone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [cep, setCep] = useState('');
  const [endereco, setEndereco] = useState('');
  const [observacoesOs, setObservacoesOs] = useState('');
  const [chavePix, setChavePix] = useState('');

  // Identidade Visual
  const [corPrimaria, setCorPrimaria] = useState(COR_PRIMARIA_PADRAO);
  const [corSecundaria, setCorSecundaria] = useState(COR_SECUNDARIA_PADRAO);

  // Coordenadas GPS e Raio do Pátio (automáticos)
  const [latGps, setLatGps] = useState<number | null>(null);
  const [lonGps, setLonGps] = useState<number | null>(null);
  const [raioGps, setRaioGps] = useState<number>(100);
  const [resolvendoLocalizacao, setResolvendoLocalizacao] = useState(false);

  // Parâmetros da Folha & Comissões
  const [diaPagamento, setDiaPagamento] = useState<number>(5);
  const [diaAdiantamento, setDiaAdiantamento] = useState<number>(20);
  const [comissaoServico, setComissaoServico] = useState<number>(15);
  const [comissaoPeca, setComissaoPeca] = useState<number>(5);
  const [pagaHoraExtra, setPagaHoraExtra] = useState<boolean>(true);
  const [valorHoraExtra, setValorHoraExtra] = useState<number>(25);
  const [margemPadrao, setMargemPadrao] = useState<string>('');
  const [taxaDebito, setTaxaDebito] = useState<string>('');
  // Índice 0 = 1x … índice 11 = 12x; texto vazio = sem taxa configurada para aquela parcela
  const [taxasCredito, setTaxasCredito] = useState<string[]>(() => Array(12).fill(''));
  const [parcelasSemJuros, setParcelasSemJuros] = useState(12);

  // Alterações não salvas: compara o formulário com o que veio do servidor (ou foi salvo por último).
  // As coordenadas ficam de fora porque o app as resolve sozinho ao carregar.
  const [baseline, setBaseline] = useState<string | null>(null);
  const [pedirBaseline, setPedirBaseline] = useState(false);
  const atual = JSON.stringify([
    nomeFantasia,
    razaoSocial,
    cnpj,
    inscricaoEstadual,
    telefone,
    whatsapp,
    email,
    cep,
    endereco,
    observacoesOs,
    chavePix,
    corPrimaria,
    corSecundaria,
    raioGps,
    diaPagamento,
    diaAdiantamento,
    comissaoServico,
    comissaoPeca,
    pagaHoraExtra,
    valorHoraExtra,
    margemPadrao,
    taxaDebito,
    taxasCredito.join('|'),
    parcelasSemJuros,
  ]);
  const sujo = jaCarregou && baseline !== null && atual !== baseline;

  useEffect(() => {
    if (!pedirBaseline) return;
    setBaseline(atual);
    setPedirBaseline(false);
  }, [pedirBaseline, atual]);

  // "Descartar alterações?" pendente: ação que só roda se a pessoa confirmar
  const [saidaPendente, setSaidaPendente] = useState<(() => void) | null>(null);
  const liberado = useRef(false);

  // Trocou de oficina: o que estava no formulário era da anterior
  useEffect(() => {
    setBaseline(null);
    setPedirBaseline(false);
    setErro(null);
    setSucessoMsg(null);
  }, [empresaId]);

  // Sem alterações (salvou, descartou ou trocou de oficina): não há mais o que confirmar
  useEffect(() => {
    if (!sujo) setSaidaPendente(null);
  }, [sujo]);

  useEffect(() => {
    onSujoChange?.(sujo);
  }, [sujo, onSujoChange]);
  useEffect(() => () => onSujoChange?.(false), [onSujoChange]);

  // Resolução automática das coordenadas sem intervenção manual do usuário
  const resolverCoordenadasAutomaticas = useCallback(async (termo: string) => {
    if (!termo || !termo.trim()) return;
    const carga = cargaAtual.current;
    try {
      setResolvendoLocalizacao(true);
      const res = await api.geocodificarEndereco(termo);
      if (carga !== cargaAtual.current) return;
      if (res && res.latitude != null && res.longitude != null) {
        setLatGps(res.latitude);
        setLonGps(res.longitude);
      }
    } catch {} finally {
      setResolvendoLocalizacao(false);
    }
  }, []);

  const carregarDados = useCallback(async () => {
    const carga = ++cargaAtual.current;
    try {
      setCarregando(true);
      setFalhaCarga(null);
      const [cfg, paramsFolha] = await Promise.all([
        api.obterConfiguracoesOficina(empresaId),
        api.obterParametrosFolha(empresaId),
      ]);
      if (carga !== cargaAtual.current) return;

      setNomeFantasia(cfg.nome_fantasia || '');
      setRazaoSocial(cfg.razao_social || '');
      setCnpj(cfg.cnpj || '');
      setInscricaoEstadual(cfg.inscricao_estadual || '');
      setTelefone(cfg.telefone || '');
      setWhatsapp(cfg.whatsapp || '');
      setEmail(cfg.email || '');
      setEndereco(cfg.endereco || '');
      setObservacoesOs(cfg.observacoes_os || '');
      setChavePix(cfg.chave_pix || '');
      setCepAutocompleteMsg(null);
      setCorPrimaria(cfg.cor_primaria || COR_PRIMARIA_PADRAO);
      setCorSecundaria(cfg.cor_secundaria || COR_SECUNDARIA_PADRAO);
      setLatGps(cfg.latitude_gps ?? null);
      setLonGps(cfg.longitude_gps ?? null);
      setRaioGps(cfg.raio_gps_metros || 100);

      // Extrai CEP do endereço caso exista no cadastro
      const cepMatch = (cfg.endereco || '').match(/\b\d{5}-?\d{3}\b/);
      setCep(cepMatch ? cepMatch[0] : '');

      // Se ainda não tiver coordenadas gravadas, busca automaticamente
      if (!cfg.latitude_gps || !cfg.longitude_gps) {
        if (cepMatch) {
          resolverCoordenadasAutomaticas(cepMatch[0]);
        } else if (cfg.endereco) {
          resolverCoordenadasAutomaticas(cfg.endereco);
        }
      }

      setDiaPagamento(paramsFolha.dia_pagamento);
      setDiaAdiantamento(paramsFolha.dia_adiantamento);
      setComissaoServico(paramsFolha.comissao_global_servico_pct);
      setComissaoPeca(paramsFolha.comissao_global_peca_pct);
      setPagaHoraExtra(paramsFolha.paga_hora_extra_padrao);
      setValorHoraExtra(paramsFolha.valor_hora_extra_padrao);
      setMargemPadrao(
        cfg.margem_padrao_pct != null ? String(cfg.margem_padrao_pct) : ''
      );
      setTaxaDebito(cfg.taxa_debito_pct != null ? String(cfg.taxa_debito_pct) : '');
      setParcelasSemJuros(cfg.parcelas_sem_juros ?? 12);
      setTaxasCredito(Array.from({ length: 12 }, (_, i) => {
        const v = cfg.taxas_credito_pct?.[String(i + 1)];
        return v != null ? String(v) : '';
      }));
      setEmpresaDosDados(empresaId);
      setPedirBaseline(true);
    } catch (e) {
      if (carga !== cargaAtual.current) return;
      const err = e as Error;
      setFalhaCarga({ empresaId, mensagem: err.message || 'Erro ao carregar dados da oficina.' });
    } finally {
      if (carga === cargaAtual.current) setCarregando(false);
    }
  }, [empresaId, resolverCoordenadasAutomaticas]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  // Com alterações não salvas, "voltar" e fechar a aba não descartam em silêncio. O app troca de tela no
  // evento popstate, então deixamos uma entrada extra no histórico: o primeiro "voltar" cai nela, na mesma
  // tela, e é aí que perguntamos.
  const empurrados = useRef(0);
  useEffect(() => {
    if (!sujo) return;
    liberado.current = false;
    const url = window.location.href;
    window.history.pushState(window.history.state, '', url);
    empurrados.current = 1;
    const aoVoltar = () => {
      if (liberado.current || window.location.href !== url) return;
      window.history.pushState(window.history.state, '', url);
      setSaidaPendente(() => () => {
        liberado.current = true;
        empurrados.current = 0;
        window.history.go(-2);
      });
    };
    const aoFechar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('popstate', aoVoltar);
    window.addEventListener('beforeunload', aoFechar);
    return () => {
      window.removeEventListener('popstate', aoVoltar);
      window.removeEventListener('beforeunload', aoFechar);
    };
  }, [sujo]);

  // Salvou ou descartou na própria tela: tira a entrada extra para o "voltar" seguinte sair de verdade
  useEffect(() => {
    if (sujo || empurrados.current === 0) return;
    empurrados.current = 0;
    window.history.go(-1);
  }, [sujo]);

  const pedirConfirmacao = (acao: () => void) => {
    if (sujo) setSaidaPendente(() => acao);
    else acao();
  };

  const dispararFeedback = (msg: string) => {
    setSucessoMsg(msg);
    setTimeout(() => setSucessoMsg(null), 4000);
  };

  // Ao digitar o CEP, busca automaticamente e popula rua/bairro/cidade e coordenadas
  const handleCepChange = async (valor: string) => {
    let v = valor.replace(/\D/g, '').slice(0, 8);
    if (v.length > 5) {
      v = `${v.slice(0, 5)}-${v.slice(5)}`;
    }
    setCep(v);
    setErro(null);
    setCepAutocompleteMsg(null);

    const digitos = v.replace(/\D/g, '');
    if (digitos.length === 8) {
      const carga = cargaAtual.current;
      try {
        setResolvendoLocalizacao(true);
        const res = await api.geocodificarEndereco(digitos);
        if (carga !== cargaAtual.current) return;
        if (res.latitude != null && res.longitude != null) {
          setLatGps(res.latitude);
          setLonGps(res.longitude);
        }
        if (res.logradouro || res.cidade) {
          const comp = res.bairro ? ` — ${res.bairro}` : '';
          const cid = res.cidade && res.estado ? ` — ${res.cidade}/${res.estado}` : '';
          const base = res.logradouro
            ? `${res.logradouro}, [Número]${comp}${cid}`
            : `[Logradouro e número]${comp}${cid}`;
          setEndereco(base);
          setCepAutocompleteMsg('Endereço preenchido pelo CEP. Troque [Número] no campo ao lado.');
        }
      } catch {
        if (carga === cargaAtual.current) {
          setCepAutocompleteMsg('CEP não localizado automaticamente. Preencha o endereço manualmente.');
        }
      } finally {
        setResolvendoLocalizacao(false);
      }
    }
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jaCarregou) return;
    if (!nomeFantasia.trim()) {
      setErro('Informe o nome fantasia da oficina.');
      setAbaAtiva('cadastro');
      return;
    }
    const docDigitos = cnpj.replace(/\D/g, '');
    if (docDigitos.length !== 11 && docDigitos.length !== 14) {
      setErro('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido para emissão de cobrança.');
      setAbaAtiva('cadastro');
      setTimeout(() => cnpjRef.current?.focus(), 0);
      return;
    }
    const cepDigitos = cep.replace(/\D/g, '');
    if (cepDigitos.length !== 8) {
      setErro('Informe o CEP da oficina com 8 dígitos (obrigatório para identificar a cidade no PIX e o ponto por GPS).');
      setAbaAtiva('cadastro');
      setTimeout(() => cepRef.current?.focus(), 0);
      return;
    }

    const carga = cargaAtual.current;
    try {
      setSalvando(true);
      setErro(null);

      // Salva dados da oficina
      const enderecoCompleto =
        cep.trim() && !endereco.includes(cep)
          ? `${endereco.trim()} — CEP ${cep.trim()}`
          : endereco.trim();

      await api.salvarConfiguracoesOficina(empresaId, {
        empresa_id: empresaId,
        nome_fantasia: nomeFantasia.trim(),
        razao_social: razaoSocial.trim(),
        cnpj: cnpj.trim(),
        inscricao_estadual: inscricaoEstadual.trim(),
        telefone: telefone.trim(),
        whatsapp: whatsapp.trim(),
        email: email.trim(),
        endereco: enderecoCompleto,
        observacoes_os: observacoesOs.trim(),
        chave_pix: chavePix.trim(),
        cor_primaria: corPrimaria,
        cor_secundaria: corSecundaria,
        latitude_gps: latGps,
        longitude_gps: lonGps,
        raio_gps_metros: raioGps,
        margem_padrao_pct:
          margemPadrao.trim() !== '' ? Number(margemPadrao.replace(',', '.')) : null,
        taxa_debito_pct: taxaDebito.trim() !== '' ? Number(taxaDebito.replace(',', '.')) : null,
        parcelas_sem_juros: parcelasSemJuros,
        taxas_credito_pct: Object.fromEntries(
          taxasCredito
            .map((v, i) => [String(i + 1), v.trim()] as const)
            .filter(([, v]) => v !== '')
            .map(([k, v]) => [k, Number(v.replace(',', '.'))])
        ),
      });

      // Salva parâmetros de folha e comissões
      await api.salvarParametrosFolha(empresaId, {
        dia_pagamento: diaPagamento,
        dia_adiantamento: diaAdiantamento,
        comissao_global_servico_pct: comissaoServico,
        comissao_global_peca_pct: comissaoPeca,
        paga_hora_extra_padrao: pagaHoraExtra,
        valor_hora_extra_padrao: valorHoraExtra,
      });

      if (carga !== cargaAtual.current) return;
      setPedirBaseline(true);
      dispararFeedback('Dados da oficina atualizados com sucesso!');
    } catch (e) {
      if (carga !== cargaAtual.current) return;
      const err = e as Error;
      setErro(err.message || 'Erro ao salvar alterações.');
    } finally {
      setSalvando(false);
    }
  };

  const temGps = latGps != null && lonGps != null;
  // Ainda sem os dados desta oficina (primeira carga ou troca de oficina): esqueleto, nunca campos de outra
  const semDados = !jaCarregou;
  const mostrarEsqueleto = carregando || semDados;

  const acoesCabecalho = (
    <>
      <Button variante="secundario" icone={FileSearch} onClick={() => setAuditoriaAberta(true)}>
        Auditoria
      </Button>
      <Button variante="fantasma" icone={RefreshCw} onClick={() => pedirConfirmacao(carregarDados)} disabled={mostrarEsqueleto}>
        Atualizar
      </Button>
    </>
  );

  // Falha na primeira carga: sem formulário vazio, que poderia ser salvo por cima dos dados reais
  useTourDaPagina(TOUR_OFICINA, !mostrarEsqueleto && !erroCarga);

  if (!carregando && semDados && erroCarga) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader titulo="Dados da oficina" />
        <Panel espaco="lg" className="space-y-4">
          <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{erroCarga}</span>
          </p>
          <p className="text-sm text-ink-muted">Nada foi alterado. Confira a conexão e tente de novo.</p>
          <Button icone={RefreshCw} onClick={carregarDados}>
            Tentar novamente
          </Button>
        </Panel>
      </div>
    );
  }

  const barraFlutuante = sujo || Boolean(saidaPendente) || Boolean(erro) || Boolean(sucessoMsg);

  if (somentePlano) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader titulo="Plano e assinatura" />
        <PlanoAssinaturaSecao
          empresaId={empresaId}
          nomeOficina={nomeFantasia}
          cnpjAtual={cnpj}
          aoAtualizarResumo={onAtualizarAssinatura}
          aoAbrirCheckout={onAbrirCheckout}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <FolhaAuditoria
        aberto={auditoriaAberta}
        empresaId={empresaId}
        aoFechar={() => setAuditoriaAberta(false)}
      />
      <PageHeader titulo="Dados da oficina" acoes={acoesCabecalho} />

      <div className="max-w-full">
        <Tabs
          itens={ABAS_OFICINA}
          ativo={abaAtiva}
          aoMudar={(id) => setAbaAtiva(id as AbaOficina)}
          rotuloGrupo="Seções da oficina"
          idPainel="painel-oficina"
          quebrar
        />
      </div>

      {erroCarga && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erroCarga}</span>
        </p>
      )}

      <div id="painel-oficina" role="tabpanel" aria-labelledby={`aba-${abaAtiva}`} className="space-y-6">
        <form noValidate onSubmit={handleSalvar} className="space-y-4">
          <div className={abaAtiva === 'cadastro' ? 'space-y-4' : 'hidden'}>
            <Secao tour="oficina-identificacao" titulo="Identificação" apoio="Nome, documentos e contatos da oficina." carregando={mostrarEsqueleto} campos={8}>
          <div className="sm:col-span-2">
            <Field rotulo="Nome fantasia *">
              <input type="text" required maxLength={150} value={nomeFantasia} onChange={(e) => setNomeFantasia(e.target.value)} />
            </Field>
          </div>
          <Field rotulo="Razão social">
            <input type="text" maxLength={150} value={razaoSocial} onChange={(e) => setRazaoSocial(e.target.value)} />
          </Field>
          <Field rotulo="CPF ou CNPJ *">
            <input
              ref={cnpjRef}
              type="text"
              required
              maxLength={20}
              value={cnpj}
              onChange={(e) => {
                e.currentTarget.setCustomValidity('');
                setErro(null);
                setCnpj(e.target.value);
              }}
              onInvalid={(e) =>
                e.currentTarget.setCustomValidity('Informe o CPF ou CNPJ da oficina.')
              }
              placeholder="000.000.000-00 ou 00.000.000/0001-00"
            />
          </Field>
          <Field rotulo="Inscrição estadual">
            <input type="text" maxLength={50} value={inscricaoEstadual} onChange={(e) => setInscricaoEstadual(e.target.value)} />
          </Field>
          <Field rotulo="E-mail">
            <input type="email" maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field rotulo="Telefone fixo">
            <input type="tel" maxLength={30} value={telefone} onChange={(e) => setTelefone(e.target.value)} />
          </Field>
          <Field rotulo="WhatsApp (com DDD)">
            <input type="tel" maxLength={30} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="Ex: 11999998888" />
          </Field>
          <div className="sm:col-span-2">
            <Field
              rotulo="Observações fixas na OS"
              dica="Sai impresso no rodapé da OS (ex.: garantia de serviços ou peças trazidas pelo cliente)."
            >
              <textarea
                rows={3}
                maxLength={1000}
                value={observacoesOs}
                onChange={(e) => setObservacoesOs(e.target.value)}
                placeholder="Ex.: Sem garantia para peças trazidas pelo cliente."
              />
            </Field>
          </div>
        </Secao>

        <Secao titulo="Endereço" apoio="Com o CEP (obrigatório), o endereço, a cidade do PIX e o pátio no mapa se preenchem sozinhos." carregando={mostrarEsqueleto} campos={2}>
          <div className="sm:col-span-2 sm:grid sm:grid-cols-3 sm:gap-4">
            <Field rotulo="CEP *" dica={cepAutocompleteMsg || '8 dígitos — preenche o endereço automaticamente.'}>
              <input
                ref={cepRef}
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                required
                value={cep}
                onChange={(e) => {
                  e.currentTarget.setCustomValidity('');
                  handleCepChange(e.target.value);
                }}
                onInvalid={(e) =>
                  e.currentTarget.setCustomValidity('Informe o CEP da oficina com 8 dígitos.')
                }
                placeholder="00000-000"
                maxLength={9}
              />
            </Field>
            <div className="mt-4 sm:col-span-2 sm:mt-0">
              <Field
                rotulo="Endereço completo"
                dica={
                  endereco.includes('[Número]')
                    ? 'Substitua [Número] pelo número da oficina.'
                    : 'A cidade deste endereço identifica o QR Code PIX.'
                }
              >
                <input
                  ref={enderecoRef}
                  type="text"
                  autoComplete="street-address"
                  maxLength={300}
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  onFocus={(e) => {
                    const idx = e.currentTarget.value.indexOf('[Número]');
                    if (idx !== -1) {
                      e.currentTarget.setSelectionRange(idx, idx + '[Número]'.length);
                    }
                  }}
                  onBlur={() => resolverCoordenadasAutomaticas(endereco)}
                  placeholder="Rua, número, bairro, cidade - UF"
                />
              </Field>
            </div>
          </div>
        </Secao>

          </div>

          <div className={abaAtiva === 'operacao' ? 'space-y-4' : 'hidden'}>
            <Secao tour="oficina-pix" titulo="Pagamento (PIX)" apoio="Como o cliente paga a ordem de serviço." carregando={mostrarEsqueleto} campos={1}>
          <div className="sm:col-span-2">
            <Field rotulo="Chave PIX" dica="Aparece nas ordens de serviço impressas. Pode ser CNPJ, e-mail, celular ou chave aleatória.">
              <input type="text" maxLength={100} value={chavePix} onChange={(e) => setChavePix(e.target.value)} placeholder="CNPJ, e-mail, celular ou chave aleatória" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field
              rotulo="Margem padrão sobre peças (%)"
              dica="Quando preenchida (ex.: 50), calcula o preço de venda automaticamente ao digitar o custo na OS."
            >
              <input
                type="number"
                step="any"
                min={0}
                max={1000}
                value={margemPadrao}
                onChange={(e) => setMargemPadrao(e.target.value)}
                placeholder="Ex.: 50"
              />
            </Field>
          </div>
          <div className="sm:col-span-2 space-y-3">
            <Field
              rotulo="Taxa do cartão de débito (%)"
              dica="Cobrada pela maquininha. Ao marcar a OS como paga no débito, o valor da taxa sai do lucro."
            >
              <input
                type="number"
                step="any"
                min={0}
                max={100}
                value={taxaDebito}
                onChange={(e) => setTaxaDebito(e.target.value)}
                placeholder="Ex.: 1,49"
              />
            </Field>
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-ink">Taxas do cartão de crédito por parcelas (%)</legend>
              <p className="mb-2 text-xs text-ink-muted">Deixe em branco a parcela que a maquininha não cobra ou que você não aceita.</p>
              <label className="mb-3 flex flex-wrap items-center gap-2 text-sm text-ink">
                Parcelar sem juros até
                <select
                  value={parcelasSemJuros}
                  onChange={(e) => setParcelasSemJuros(Number(e.target.value))}
                  className="h-10 min-h-11 md:min-h-10 rounded-lg border border-line-strong bg-sunken px-2 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <option value={0}>nenhuma (sempre com juros)</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n}x</option>
                  ))}
                </select>
                <span className="text-xs text-ink-muted">Sem juros a oficina paga a taxa; acima disso o cliente paga a taxa.</span>
              </label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {taxasCredito.map((v, i) => (
                  <label key={i} className="flex items-center gap-2 text-sm text-ink">
                    <span className="w-8 shrink-0 tabular-nums text-ink-muted">{i + 1}x</span>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      max={100}
                      value={v}
                      aria-label={`Taxa do crédito em ${i + 1}x (%)`}
                      onChange={(e) => setTaxasCredito((ant) => ant.map((x, j) => (j === i ? e.target.value : x)))}
                      className="h-10 min-h-11 md:min-h-10 w-full rounded-lg border border-line-strong bg-sunken px-2 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    />
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </Secao>

        <Secao tour="oficina-gps" titulo="Ponto (GPS)" apoio="A equipe só registra o ponto dentro do raio do pátio." carregando={mostrarEsqueleto} campos={1}>
          <div className="sm:col-span-2 space-y-4">
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
              <Field rotulo="Raio de tolerância (metros)">
                <input
                  type="number"
                  min={20}
                  max={1000}
                  value={raioGps}
                  onChange={(e) => setRaioGps(parseInt(e.target.value, 10) || 100)}
                  className="h-10 min-h-11 md:min-h-10 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                />
              </Field>
              {temGps && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${latGps},${lonGps}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-muted underline underline-offset-4 hover:text-ink sm:justify-end"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Ver no Google Maps</span>
                </a>
              )}
            </div>

            <div aria-live="polite" className="text-sm">
              {resolvendoLocalizacao ? (
                <span className="flex items-center gap-2 text-ink-muted">
                  <RefreshCw className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Localizando o pátio pelo CEP ou endereço…
                </span>
              ) : temGps ? (
                <span className="flex items-center gap-2 text-success">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Pátio localizado. A equipe só registra ponto a até {raioGps} m daqui.
                </span>
              ) : (
                <span className="text-warning">
                  Preencha o CEP ou o endereço da oficina para localizar o pátio no mapa.
                </span>
              )}
            </div>

            {/* MAPA AUTOMÁTICO DO PÁTIO */}
            {temGps && (
              <div className="relative h-52 w-full overflow-hidden rounded-xl bg-sunken sm:h-64">
                <iframe
                  title="Pátio da oficina"
                  width="100%"
                  height="100%"
                  frameBorder="0"
                  scrolling="no"
                  marginHeight={0}
                  marginWidth={0}
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${lonGps - 0.003}%2C${latGps - 0.002}%2C${lonGps + 0.003}%2C${latGps + 0.002}&layer=mapnik&marker=${latGps}%2C${lonGps}`}
                  className="h-full w-full"
                />
              </div>
            )}
          </div>
        </Secao>

          </div>

          <div className={abaAtiva === 'folha' ? 'space-y-4' : 'hidden'}>
            <Secao tour="oficina-folha" titulo="Folha e comissões" apoio="Regras padrão, usadas quando o colaborador não tem uma taxa própria." carregando={mostrarEsqueleto} campos={6}>
          <Field rotulo="Dia de pagamento da folha" dica="Ex.: dia 5 do mês seguinte">
            <input
              type="number"
              min={1}
              max={31}
              value={diaPagamento}
              onChange={(e) => setDiaPagamento(parseInt(e.target.value, 10) || 5)}
              className="h-10 min-h-11 md:min-h-10 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </Field>
          <Field rotulo="Dia do vale / adiantamento" dica="Ex.: dia 20 do mês">
            <input
              type="number"
              min={1}
              max={31}
              value={diaAdiantamento}
              onChange={(e) => setDiaAdiantamento(parseInt(e.target.value, 10) || 20)}
              className="h-10 min-h-11 md:min-h-10 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </Field>
          <Field rotulo="Comissão de mão de obra (%)" dica="Usada quando o mecânico não tem taxa individual">
            <input
              type="number"
              step="any"
              min={0}
              max={100}
              value={comissaoServico}
              onChange={(e) => setComissaoServico(parseFloat(e.target.value) || 0)}
              className="h-10 min-h-11 md:min-h-10 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </Field>
          <Field rotulo="Comissão de peças (%)">
            <input
              type="number"
              step="any"
              min={0}
              max={100}
              value={comissaoPeca}
              onChange={(e) => setComissaoPeca(parseFloat(e.target.value) || 0)}
              className="h-10 min-h-11 md:min-h-10 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </Field>
          <Field rotulo="Valor da hora extra (R$/h)">
            <input
              type="number"
              step="any"
              min={0}
              value={valorHoraExtra}
              onChange={(e) => setValorHoraExtra(parseFloat(e.target.value) || 0)}
              className="h-10 min-h-11 md:min-h-10 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </Field>
          <label className="flex min-h-11 cursor-pointer select-none items-center gap-3 text-sm font-medium text-ink sm:self-end">
            <input
              type="checkbox"
              checked={pagaHoraExtra}
              onChange={(e) => setPagaHoraExtra(e.target.checked)}
              className="h-5 w-5 cursor-pointer rounded accent-brand"
            />
            Pagar hora extra por padrão
          </label>
        </Secao>

          </div>

          {/* BARRA DE SALVAR: visível nas abas de edição ou quando houver alterações pendentes */}
          {!mostrarEsqueleto && ((abaAtiva !== 'plano' && abaAtiva !== 'fiscal') || barraFlutuante) && (
          <div
            className={
              barraFlutuante
                ? 'sticky bottom-[var(--barra-inferior-h,calc(60px+max(0.25rem,env(safe-area-inset-bottom))))] z-30 rounded-2xl bg-surface p-3 ring-1 ring-line-strong lg:bottom-4'
                : 'rounded-2xl bg-surface p-3'
            }
          >
            {saidaPendente ? (
              <div role="alert" ref={(el) => el?.scrollIntoView({ block: 'nearest' })} className="space-y-3">
                <p className="text-sm font-medium text-ink">Descartar alterações? O que você digitou será perdido.</p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button variante="secundario" onClick={() => setSaidaPendente(null)}>
                    Continuar editando
                  </Button>
                  <Button
                    variante="perigo"
                    onClick={() => {
                      const sair = saidaPendente;
                      setSaidaPendente(null);
                      sair();
                    }}
                  >
                    Descartar
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {erro && (
                  <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{erro}</span>
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <div aria-live="polite" className="min-w-0 basis-full text-sm sm:flex-1 sm:basis-0">
                    {sucessoMsg ? (
                      <p role="status" className="flex items-center gap-2 font-medium text-success">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{sucessoMsg}</span>
                      </p>
                    ) : sujo ? (
                      <p className="text-ink-muted">Alterações não salvas</p>
                    ) : null}
                  </div>
                  {sujo && (
                    <Button variante="fantasma" onClick={() => setSaidaPendente(() => carregarDados)} className="flex-1 sm:flex-none">
                      Descartar alterações
                    </Button>
                  )}
                  <Button type="submit" carregando={salvando} className="flex-1 sm:flex-none">
                    {salvando ? 'Salvando…' : 'Salvar alterações'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
        </form>


        {abaAtiva === 'fiscal' && <SecaoFiscalOficina empresaId={empresaId} />}

        {abaAtiva === 'plano' && (
          <PlanoAssinaturaSecao
            empresaId={empresaId}
            nomeOficina={nomeFantasia}
            cnpjAtual={cnpj}
            aoAtualizarResumo={onAtualizarAssinatura}
            aoAbrirCheckout={onAbrirCheckout}
          />
        )}
      </div>
    </div>
  );
}
