// Fila de lançamentos feitos SEM INTERNET.
//
// Na roça o sinal cai: em vez de perder o lançamento, o app guarda os dados no
// próprio aparelho (localStorage) e envia sozinho quando a internet volta (ou
// quando a pessoa toca em "Enviar agora"). Cada lançamento vai inteiro numa
// chamada (/api/colheita/lote); se a nota já tiver sido lançada, o servidor
// recusa e o lançamento fica na fila com o aviso, sem duplicar.

export type LancamentoPendente = {
  id: string;
  criadoEm: string;
  /** Texto curto para a pessoa reconhecer o lançamento na lista. */
  resumo: string;
  /** Corpos prontos para POST /api/colheita, na ordem. */
  colheitas: Record<string, unknown>[];
  /** Quantas de `colheitas` o servidor já aceitou. */
  enviadas: number;
  /** Corpo para POST /api/lancamento-custo (null = sem custo). */
  custo: Record<string, unknown> | null;
  /** Último erro do servidor (dado recusado), se houver. */
  erro?: string;
};

const CHAVE = "docampo-lancamentos-pendentes";
const EVENTO = "docampo-fila-mudou";

function ler(): LancamentoPendente[] {
  try {
    const bruto = localStorage.getItem(CHAVE);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function gravar(lista: LancamentoPendente[]) {
  try {
    if (lista.length === 0) localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    /* sem armazenamento: nada a fazer */
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function lerFila(): LancamentoPendente[] {
  return ler();
}

export function guardarNaFila(item: Omit<LancamentoPendente, "id" | "criadoEm" | "enviadas">) {
  const novo: LancamentoPendente = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    criadoEm: new Date().toISOString(),
    enviadas: 0,
  };
  gravar([...ler(), novo]);
}

/** Falha de rede (sem sinal), e não um "não" do servidor. */
export function ehFalhaDeRede(e: unknown) {
  return e instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false);
}

// Para o useSyncExternalStore: muda quando a fila muda (nesta ou noutra aba).
export function assinarFila(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}
export function fotoDaFila(): string {
  try {
    return localStorage.getItem(CHAVE) ?? "";
  } catch {
    return "";
  }
}

let enviando = false;

/**
 * Envia o que está na fila. Para no primeiro sinal de falta de internet (o
 * resto fica para a próxima). Lançamento que o servidor recusa fica na fila
 * com o erro, para a pessoa ver — não é descartado sozinho.
 */
export async function enviarFila(): Promise<{ enviados: number; restantes: number }> {
  if (enviando) return { enviados: 0, restantes: ler().length };
  enviando = true;
  let enviados = 0;
  try {
    for (const item of ler()) {
      let atual = { ...item, erro: undefined as string | undefined };
      try {
        // O que falta do lançamento vai numa chamada só: o servidor confere a
        // nota repetida antes e grava tudo ou nada.
        if (atual.enviadas < atual.colheitas.length) {
          const res = await fetch("/api/colheita/lote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ colheitas: atual.colheitas.slice(atual.enviadas) }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw Object.assign(new Error(err?.error ?? `Erro ${res.status}`), { recusado: true });
          }
          atual = { ...atual, enviadas: atual.colheitas.length };
          gravar(ler().map((x) => (x.id === atual.id ? atual : x)));
        }
        if (atual.custo) {
          const res = await fetch("/api/lancamento-custo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(atual.custo),
          });
          if (!res.ok) throw Object.assign(new Error(`Custo: erro ${res.status}`), { recusado: true });
        }
        gravar(ler().filter((x) => x.id !== atual.id));
        enviados += 1;
      } catch (e) {
        if (e && typeof e === "object" && "recusado" in e) {
          const msg = e instanceof Error ? e.message : "Recusado pelo servidor";
          gravar(ler().map((x) => (x.id === atual.id ? { ...atual, erro: msg } : x)));
          continue;
        }
        break; // sem internet: tenta de novo depois
      }
    }
  } finally {
    enviando = false;
  }
  return { enviados, restantes: ler().length };
}

export function descartarDaFila(id: string) {
  gravar(ler().filter((x) => x.id !== id));
}
