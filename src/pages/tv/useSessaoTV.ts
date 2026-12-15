import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api/client';
import type { PayloadTV, SessaoTV } from '../../types';

export const CHAVE_TOKEN_TV = 'mecanify_tv_token';
export const INTERVALO_TV_MS = 45_000;
const INTERVALO_PENDENTE_MS = 3_000;

type Leitores = { parear: typeof api.tvPareamento; ler: (token: string) => Promise<SessaoTV> };
const PADRAO: Leitores = { parear: api.tvPareamento, ler: api.tvSessao };

function lerToken(): string | null {
  try {
    return localStorage.getItem(CHAVE_TOKEN_TV);
  } catch {
    return null;
  }
}
function gravarToken(t: string | null) {
  try {
    if (t) localStorage.setItem(CHAVE_TOKEN_TV, t);
    else localStorage.removeItem(CHAVE_TOKEN_TV);
  } catch {
    /* sem localStorage: a TV pede um código novo a cada abertura */
  }
}

/**
 * Sessão da TV: sem token pede um código; pendente consulta a cada 3 s até alguém digitar o código; conectada atualiza
 * a cada 45 s. Falha de rede mantém a última tela (`reconectando`); desconectada (404) ou código vencido (410) recomeça.
 */
export function useSessaoTV(leitores: Leitores = PADRAO) {
  const [codigo, setCodigo] = useState<string | null>(null);
  const [dados, setDados] = useState<PayloadTV | null>(null);
  const [reconectando, setReconectando] = useState(false);
  const [proximaEm, setProximaEm] = useState<number | null>(null);
  const ref = useRef(leitores);
  ref.current = leitores;

  useEffect(() => {
    let vivo = true;
    let timer = 0;
    let temDados = false;
    const agendar = (ms: number) => {
      setProximaEm(Date.now() + ms);
      timer = window.setTimeout(() => void ciclo(), ms);
    };
    const ciclo = async () => {
      try {
        let token = lerToken();
        if (!token) {
          const p = await ref.current.parear();
          if (!vivo) return; // ciclo abandonado (tela fechada ou efeito refeito) não troca o token da TV
          gravarToken(p.token);
          token = p.token;
        }
        const s = await ref.current.ler(token);
        if (!vivo) return;
        setReconectando(false);
        if (s.estado === 'PENDENTE') {
          temDados = false;
          setCodigo(s.codigo);
          setDados(null);
          agendar(INTERVALO_PENDENTE_MS);
        } else {
          temDados = true;
          setCodigo(null);
          setDados(s.dados);
          agendar(INTERVALO_TV_MS);
        }
      } catch (e) {
        if (!vivo) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
          gravarToken(null);
          temDados = false;
          setDados(null);
          agendar(0);
        } else {
          setReconectando(true);
          agendar(temDados ? INTERVALO_TV_MS : 5_000);
        }
      }
    };
    void ciclo();
    return () => {
      vivo = false;
      window.clearTimeout(timer);
    };
  }, []);

  return { codigo, dados, reconectando, proximaEm };
}
