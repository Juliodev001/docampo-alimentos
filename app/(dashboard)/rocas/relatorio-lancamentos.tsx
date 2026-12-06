"use client";

import { useMemo, useRef, useState } from "react";
import SelectBusca from "@/components/select-busca";
import { arredondarCaixas } from "@/lib/fechamento-calc";
import { enviarReciboWhatsApp } from "@/lib/enviar-whatsapp";
import { hojeISO } from "@/lib/utils";

// Janela "Enviar relatório" da aba Lançamentos: escolhe Produtor ou Meeiro,
// a pessoa e o período, mostra os lançamentos com o dia e a HORA em que foram
// feitos (para achar o certo), e manda o relatório como IMAGEM JPEG pelo
// WhatsApp — quem está na roça abre imagem sem problema, PDF nem sempre.

const NAVY = "#2d3561";
const GREEN = "#16a34a";
const GRAY = "#6b7280";

type ColheitaRel = {
  id: string;
  data: string;
  createdAt?: string;
  produtoNome: string;
  produtorId: string | null;
  produtorNome: string | null;
  parceiroId: string | null;
  parceiroNome: string | null;
  quantidadeTotal: number;
  descarte: number;
  preco: number;
  percParceiro: number;
  nrDoc: string | null;
};
type Pessoa = { id: string; nome: string; codigo: string | null; telefone: string | null; produtorNome?: string };

const fmtR = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtQ = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dm = (ds: string) => `${ds.slice(8, 10)}/${ds.slice(5, 7)}`;
const dma = (ds: string) => `${dm(ds)}/${ds.slice(0, 4)}`;
// Hora em que o lançamento foi registrado, no horário de Brasília.
const lancadoEm = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
function menosDias(ds: string, n: number) {
  const d = new Date(`${ds}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export default function RelatorioLancamentos({
  colheitas,
  produtores,
  meeiros,
  onClose,
}: {
  colheitas: ColheitaRel[];
  produtores: Pessoa[];
  meeiros: Pessoa[];
  onClose: () => void;
}) {
  const hoje = hojeISO();
  const [tipo, setTipo] = useState<"produtor" | "meeiro">("produtor");
  const [pessoaId, setPessoaId] = useState("");
  const [de, setDe] = useState(menosDias(hoje, 6));
  const [ate, setAte] = useState(hoje);
  const [desmarcados, setDesmarcados] = useState<Set<string>>(new Set());
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [emitidoEm] = useState(() => new Date());
  const cartaoRef = useRef<HTMLDivElement>(null);

  const pessoas = tipo === "produtor" ? produtores : meeiros;
  const pessoa = pessoas.find((p) => p.id === pessoaId) ?? null;

  const encontrados = useMemo(() => {
    if (!pessoaId) return [] as ColheitaRel[];
    return colheitas
      .filter((c) => (tipo === "produtor" ? c.produtorId === pessoaId : c.parceiroId === pessoaId))
      .filter((c) => {
        const ds = c.data.slice(0, 10);
        return ds >= de && ds <= ate;
      })
      .sort((a, b) =>
        a.data === b.data ? (a.createdAt ?? "").localeCompare(b.createdAt ?? "") : a.data.localeCompare(b.data),
      );
  }, [colheitas, tipo, pessoaId, de, ate]);
  const marcados = encontrados.filter((c) => !desmarcados.has(c.id));

  const linhas = marcados.map((c) => {
    const liquido = c.quantidadeTotal - c.descarte;
    const cxMeeiro = arredondarCaixas(liquido * (c.percParceiro / 100));
    return {
      c,
      caixas: tipo === "produtor" ? liquido : cxMeeiro,
      valor: tipo === "produtor" ? liquido * c.preco : cxMeeiro * c.preco,
    };
  });
  const totalCaixas = linhas.reduce((s, l) => s + l.caixas, 0);
  const totalValor = linhas.reduce((s, l) => s + l.valor, 0);

  function trocarTipo(t: "produtor" | "meeiro") {
    setTipo(t);
    setPessoaId("");
    setDesmarcados(new Set());
  }
  function alternar(id: string) {
    setDesmarcados((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function enviar() {
    if (!pessoa || !cartaoRef.current || marcados.length === 0) return;
    setEnviando(true);
    setErro("");
    try {
      const html2canvas = (await import("html2canvas-pro")).default;
      const el = cartaoRef.current;
      const canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        width: el.scrollWidth,
        height: el.scrollHeight,
        windowWidth: el.scrollWidth,
        windowHeight: el.scrollHeight,
        scrollX: 0,
        scrollY: 0,
      });
      const blob: Blob = await new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao gerar a imagem"))), "image/jpeg", 0.92),
      );
      const slug = pessoa.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
      await enviarReciboWhatsApp(blob, `relatorio-lancamentos-${slug}.jpg`, {
        telefone: pessoa.telefone,
        texto: `Relatório de lançamentos — ${pessoa.nome} (${dm(de)} a ${dm(ate)})`,
      });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar a imagem");
    } finally {
      setEnviando(false);
    }
  }

  const lbl: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 };
  const inp: React.CSSProperties = { width: "100%", border: "1.5px solid #e5e7eb", borderRadius: 8, padding: "9px 12px", fontSize: 14, color: "#111827", boxSizing: "border-box", background: "#fff" };
  const aba = (t: "produtor" | "meeiro", rotulo: string) => (
    <button
      type="button"
      onClick={() => trocarTipo(t)}
      style={{ flex: 1, padding: "8px 0", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 600, background: tipo === t ? NAVY : "transparent", color: tipo === t ? "#fff" : GRAY }}
    >
      {rotulo}
    </button>
  );
  const th: React.CSSProperties = { padding: "6px 6px", fontSize: 11, color: GRAY, fontWeight: 700, textAlign: "right", borderBottom: "1.5px solid #e5e7eb", whiteSpace: "nowrap" };
  const td: React.CSSProperties = { padding: "6px 6px", fontSize: 12, color: "#111827", textAlign: "right", borderBottom: "1px solid #f3f4f6", whiteSpace: "nowrap" };

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 60 }} />
      <div
        className="lanc-modal"
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 640, maxWidth: "96vw", maxHeight: "94vh", overflowY: "auto", background: "#fff", borderRadius: 16, zIndex: 70, boxShadow: "0 20px 60px rgba(0,0,0,0.18)" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "14px 20px", borderBottom: "1px solid #f3f4f6" }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: NAVY, margin: 0 }}>Enviar relatório de lançamentos</h2>
            <p style={{ fontSize: 12, color: GRAY, margin: "2px 0 0" }}>Vai como imagem pelo WhatsApp.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", fontSize: 22, lineHeight: 1 }}>
            ×
          </button>
        </div>

        <div style={{ padding: "14px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", background: "#f3f4f6", borderRadius: 10, padding: 3 }}>
            {aba("produtor", "Produtor")}
            {aba("meeiro", "Meeiro")}
          </div>

          <div>
            <label style={lbl}>{tipo === "produtor" ? "Produtor" : "Meeiro"}</label>
            <SelectBusca
              value={pessoaId}
              onChange={(v) => {
                setPessoaId(v);
                setDesmarcados(new Set());
              }}
              options={pessoas.map((p) => ({
                value: p.id,
                label: `${p.codigo ? `${p.codigo} – ` : ""}${p.nome}${p.produtorNome ? ` (${p.produtorNome})` : ""}`,
              }))}
              placeholder={tipo === "produtor" ? "Selecione o produtor" : "Selecione o meeiro"}
              style={inp}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 10 }}>
            <div>
              <label style={lbl}>De</label>
              <input type="date" value={de} onChange={(e) => e.target.value && setDe(e.target.value)} style={inp} />
            </div>
            <div>
              <label style={lbl}>Até</label>
              <input type="date" value={ate} onChange={(e) => e.target.value && setAte(e.target.value)} style={inp} />
            </div>
          </div>

          {pessoa && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: NAVY }}>
                  Lançamentos ({marcados.length} de {encontrados.length} marcados)
                </span>
                {encontrados.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDesmarcados(desmarcados.size > 0 ? new Set() : new Set(encontrados.map((c) => c.id)))}
                    style={{ background: "none", border: "none", color: NAVY, fontSize: 12, textDecoration: "underline", cursor: "pointer" }}
                  >
                    {desmarcados.size > 0 ? "Marcar todos" : "Desmarcar todos"}
                  </button>
                )}
              </div>
              {encontrados.length === 0 ? (
                <p style={{ fontSize: 13, color: GRAY, margin: 0, padding: "10px 0" }}>Nenhum lançamento neste período.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 220, overflowY: "auto" }}>
                  {encontrados.map((c) => (
                    <label
                      key={c.id}
                      style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", borderRadius: 8, border: "1px solid #f3f4f6", cursor: "pointer", fontSize: 13, color: "#111827" }}
                    >
                      <input type="checkbox" checked={!desmarcados.has(c.id)} onChange={() => alternar(c.id)} style={{ width: 16, height: 16, accentColor: GREEN, flexShrink: 0 }} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong>{dm(c.data.slice(0, 10))}</strong> · {c.produtoNome.toUpperCase()} · {fmtQ(c.quantidadeTotal)} cx
                        {tipo === "meeiro" && c.produtorNome ? ` · ${c.produtorNome}` : ""}
                        <span style={{ display: "block", fontSize: 11, color: GRAY }}>
                          Lançado em {lancadoEm(c.createdAt)}
                          {c.nrDoc ? ` · Doc ${c.nrDoc}` : ""}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {pessoa && marcados.length > 0 && (
            <div>
              <span style={{ fontSize: 12, fontWeight: 600, color: GRAY }}>Imagem que será enviada</span>
              <div style={{ overflowX: "auto", border: "1px solid #e5e7eb", borderRadius: 10, marginTop: 4 }}>
                {/* Este cartão é o que vira a imagem JPEG. */}
                <div ref={cartaoRef} style={{ width: 560, background: "#fff", padding: 20, fontFamily: "Arial, sans-serif", color: "#111827" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: `3px solid ${NAVY}`, paddingBottom: 10, marginBottom: 10 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo01.png" alt="Do Campo" style={{ height: 40 }} />
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: NAVY }}>Relatório de lançamentos</div>
                      <div style={{ fontSize: 12, color: GRAY }}>Do Campo Alimentos</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 13, marginBottom: 10, lineHeight: 1.5 }}>
                    <div>
                      <strong>{tipo === "produtor" ? "Produtor" : "Meeiro"}:</strong> {pessoa.nome}
                      {pessoa.produtorNome ? ` (produtor ${pessoa.produtorNome})` : ""}
                    </div>
                    <div>
                      <strong>Período:</strong> {dma(de)} a {dma(ate)}
                    </div>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        <th style={{ ...th, textAlign: "left" }}>Dia</th>
                        <th style={{ ...th, textAlign: "left" }}>Lançado em</th>
                        <th style={{ ...th, textAlign: "left" }}>{tipo === "produtor" ? "Produto" : "Produtor"}</th>
                        <th style={th}>{tipo === "produtor" ? "Caixas" : "Cx meeiro"}</th>
                        <th style={th}>Preço</th>
                        <th style={th}>Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linhas.map(({ c, caixas, valor }) => (
                        <tr key={c.id}>
                          <td style={{ ...td, textAlign: "left" }}>{dm(c.data.slice(0, 10))}</td>
                          <td style={{ ...td, textAlign: "left", color: GRAY }}>{lancadoEm(c.createdAt)}</td>
                          <td style={{ ...td, textAlign: "left" }}>{tipo === "produtor" ? c.produtoNome.toUpperCase() : c.produtorNome ?? "—"}</td>
                          <td style={td}>
                            {fmtQ(caixas)}
                            {tipo === "meeiro" && (
                              <span style={{ color: GRAY, fontSize: 10 }}> ({c.percParceiro}% de {fmtQ(c.quantidadeTotal - c.descarte)})</span>
                            )}
                          </td>
                          <td style={td}>{fmtR(c.preco)}</td>
                          <td style={{ ...td, fontWeight: 700 }}>{fmtR(valor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, padding: "8px 10px", background: "#f0fdf4", borderRadius: 8, fontSize: 13 }}>
                    <span>
                      <strong>{linhas.length}</strong> lançamento{linhas.length === 1 ? "" : "s"} · <strong>{fmtQ(totalCaixas)}</strong> cx
                    </span>
                    <strong style={{ color: GREEN }}>{fmtR(totalValor)}</strong>
                  </div>
                  <div style={{ fontSize: 10, color: "#9ca3af", marginTop: 8 }}>
                    Emitido em {emitidoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Valores dos lançamentos, antes dos descontos do fechamento.
                  </div>
                </div>
              </div>
              {!pessoa.telefone && (
                <p style={{ fontSize: 11, color: "#b45309", margin: "6px 0 0" }}>
                  {pessoa.nome} não tem telefone no cadastro: no computador o WhatsApp abre para você escolher o contato.
                </p>
              )}
            </div>
          )}
          {erro && <p style={{ color: "#e8255a", fontSize: 13, margin: 0 }}>{erro}</p>}
        </div>

        <div className="lanc-m-rodape" style={{ display: "flex", gap: 10, padding: "12px 20px 16px", borderTop: "1px solid #f3f4f6", background: "#fff" }}>
          <button type="button" onClick={onClose} style={{ flex: 1, background: "#f3f4f6", color: "#374151", border: "none", borderRadius: 8, padding: "11px 0", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
            Fechar
          </button>
          <button
            type="button"
            onClick={enviar}
            disabled={!pessoa || marcados.length === 0 || enviando}
            style={{
              flex: 2,
              background: !pessoa || marcados.length === 0 ? "#9ca3af" : "#25d366",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              padding: "11px 0",
              fontSize: 14,
              fontWeight: 700,
              cursor: !pessoa || marcados.length === 0 ? "not-allowed" : enviando ? "wait" : "pointer",
            }}
          >
            {enviando ? "Gerando imagem..." : "Enviar imagem pelo WhatsApp"}
          </button>
        </div>
      </div>
    </>
  );
}
