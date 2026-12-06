"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { assinarFila, descartarDaFila, enviarFila, fotoDaFila, type LancamentoPendente } from "./fila-offline";

// Aviso da aba Lançamentos: mostra quando o aparelho está sem internet e os
// lançamentos guardados esperando sinal. Envia sozinho quando a internet volta.

const assinarRede = (aviso: () => void) => {
  window.addEventListener("online", aviso);
  window.addEventListener("offline", aviso);
  return () => {
    window.removeEventListener("online", aviso);
    window.removeEventListener("offline", aviso);
  };
};

export default function FilaOffline() {
  const router = useRouter();
  const online = useSyncExternalStore(assinarRede, () => navigator.onLine, () => true);
  const foto = useSyncExternalStore(assinarFila, fotoDaFila, () => "");
  const [enviando, setEnviando] = useState(false);
  const [aberta, setAberta] = useState(false);

  let pendentes: LancamentoPendente[] = [];
  try {
    pendentes = foto ? JSON.parse(foto) : [];
  } catch {
    pendentes = [];
  }

  async function enviar() {
    setEnviando(true);
    try {
      const r = await enviarFila();
      if (r.enviados > 0) router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  // Ao abrir a tela e sempre que a internet volta: tenta mandar o que ficou.
  useEffect(() => {
    const tentar = () => {
      if (!navigator.onLine) return;
      enviarFila().then((r) => {
        if (r.enviados > 0) router.refresh();
      });
    };
    tentar();
    window.addEventListener("online", tentar);
    return () => window.removeEventListener("online", tentar);
  }, [router]);

  if (online && pendentes.length === 0) return null;

  const comErro = pendentes.filter((p) => p.erro);

  return (
    <div
      style={{
        background: online ? "#fff7ed" : "#fef2f2",
        border: `1.5px solid ${online ? "#fed7aa" : "#fecaca"}`,
        borderRadius: 12,
        padding: "10px 12px",
        marginBottom: 12,
        fontSize: 13,
        color: online ? "#9a3412" : "#991b1b",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <strong style={{ flex: "1 1 200px" }}>
          {!online
            ? "Sem internet — pode lançar normalmente, fica guardado no aparelho."
            : `${pendentes.length} lançamento${pendentes.length === 1 ? "" : "s"} guardado${pendentes.length === 1 ? "" : "s"} no aparelho, esperando envio.`}
          {!online && pendentes.length > 0 && ` (${pendentes.length} guardado${pendentes.length === 1 ? "" : "s"})`}
        </strong>
        {pendentes.length > 0 && (
          <button
            type="button"
            onClick={() => setAberta((v) => !v)}
            style={{ background: "none", border: "none", color: "inherit", textDecoration: "underline", cursor: "pointer", fontSize: 12, padding: 0 }}
          >
            {aberta ? "Esconder" : "Ver"}
          </button>
        )}
        {online && pendentes.length > 0 && (
          <button
            type="button"
            onClick={enviar}
            disabled={enviando}
            style={{ padding: "6px 12px", borderRadius: 8, border: "none", background: "#ea580c", color: "#fff", fontWeight: 600, fontSize: 12, cursor: enviando ? "wait" : "pointer" }}
          >
            {enviando ? "Enviando..." : "Enviar agora"}
          </button>
        )}
      </div>
      {comErro.length > 0 && (
        <p style={{ margin: "6px 0 0", fontSize: 12 }}>
          {comErro.length} não foi aceito pelo sistema — veja o motivo abaixo e confira os dados.
        </p>
      )}
      {aberta && (
        <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 4 }}>
          {pendentes.map((p) => (
            <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, background: "#fff", borderRadius: 8, padding: "6px 8px" }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                {p.resumo}
                {p.erro && <span style={{ display: "block", color: "#b91c1c" }}>Motivo: {p.erro}</span>}
              </span>
              {p.erro && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Descartar este lançamento guardado? Ele não será enviado.")) descartarDaFila(p.id);
                  }}
                  style={{ background: "none", border: "1px solid #fca5a5", color: "#b91c1c", borderRadius: 6, padding: "3px 8px", fontSize: 11, cursor: "pointer" }}
                >
                  Descartar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
