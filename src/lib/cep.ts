import { useCallback, useRef, useState } from 'react';
import { api } from '../api/client';

export function digitosCep(valor?: string | null): string {
  return (valor || '').replace(/\D/g, '').slice(0, 8);
}

export function formatarCep(valor?: string | null): string {
  const d = digitosCep(valor);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function extrairCepDeTexto(texto?: string | null): string {
  const m = (texto || '').match(/\b(\d{5})-?(\d{3})\b/);
  return m ? `${m[1]}${m[2]}` : '';
}

export interface RetornoCep {
  cep: string;
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
  ibge: string;
}

/** Dispara ViaCEP automaticamente ao atingir 8 dígitos (no último dígito ou na carga inicial). */
export function useBuscaCepAutomatica() {
  const [buscandoCep, setBuscandoCep] = useState(false);
  const ultimoCep = useRef<string>('');

  const marcarCepResolvido = useCallback((valor?: string | null) => {
    ultimoCep.current = digitosCep(valor);
  }, []);

  const buscarSeCompleto = useCallback(
    async (
      valor: string,
      aoEncontrar: (dados: RetornoCep) => void,
      aoErro?: (mensagem: string) => void
    ) => {
      const d = digitosCep(valor);
      if (d.length < 8) {
        ultimoCep.current = '';
        return;
      }
      if (d === ultimoCep.current) return;
      ultimoCep.current = d;
      setBuscandoCep(true);
      try {
        const res = await api.buscarViaCep(d);
        if (ultimoCep.current !== d) return;
        aoEncontrar(res);
      } catch (e) {
        if (ultimoCep.current === d) {
          ultimoCep.current = '';
          aoErro?.((e as Error).message || 'CEP não localizado.');
        }
      } finally {
        setBuscandoCep(false);
      }
    },
    []
  );

  return { buscandoCep, buscarSeCompleto, marcarCepResolvido };
}
