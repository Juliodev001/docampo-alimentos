"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { linkWhatsApp } from "@/lib/enviar-whatsapp";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";

// Painel "Seus lançamentos" da aba Lançamentos: quanto o usuário logado lançou
// no dia escolhido e nos últimos 7 dias, e o botão que manda o relatório desse
// dia pelo WhatsApp (o atendente presta conta do que lançou). Feito para caber
// no celular.

const NAVY = "#2d3561";
const GREEN = "#16a34a";
const GRAY = "#6b7280";

export type ColheitaMin = {
  data: string;
  quantidadeTotal: number;
  descarte: number;
  preco: number;
  responsavelId?: string | null;
  produtorNome?: string | null;
  produtoNome?: string;
  parceiroNome?: string | null;
  nrDoc?: string | null;
};

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const fmtR = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtQ = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

// Dia de calendário (AAAA-MM-DD) no relógio do aparelho — o mesmo dia que a
// pessoa escolhe no campo Data do lançamento.
export function diaLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Texto do relatório do dia (lançamentos de um usuário) para mandar pelo WhatsApp. */
export function textoRelatorioDia(
  colheitas: ColheitaMin[],
  usuarioId: string,
  usuarioNome: string | null | undefined,
  dia: string,
) {
  const doDia = colheitas.filter((c) => c.responsavelId === usuarioId && c.data.slice(0, 10) === dia);
  const dataBR = `${DIAS[new Date(`${dia}T12:00:00`).getDay()]} ${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
  let caixas = 0;
  let valor = 0;
  const linhas = doDia.map((c, i) => {
    const liquido = c.quantidadeTotal - c.descarte;
    caixas += c.quantidadeTotal;
    valor += liquido * c.preco;
    const extra = [
      c.descarte > 0 ? `descarte ${fmtQ(c.descarte)}` : "",
      c.parceiroNome ? `Meeiro: ${c.parceiroNome}` : "",
      c.nrDoc ? `Doc ${c.nrDoc}` : "",
    ].filter(Boolean).join(" · ");
    return `${i + 1}. ${c.produtorNome ?? "—"} — ${(c.produtoNome ?? "").toUpperCase()}\n` +
      `   ${fmtQ(c.quantidadeTotal)} cx × ${fmtR(c.preco)} = ${fmtR(liquido * c.preco)}` +
      (extra ? `\n   ${extra}` : "");
  });
  return [
    "*Relatório de lançamentos*",
    `Data: ${dataBR}`,
    `Lançado por: ${usuarioNome || "—"}`,
    "",
    ...(linhas.length > 0 ? linhas : ["Nenhum lançamento neste dia."]),
    "",
    `*Total do dia:* ${doDia.length} lançamento${doDia.length === 1 ? "" : "s"} · ${fmtQ(caixas)} cx · ${fmtR(valor)}`,
  ].join("\n");
}

const semInscricao = () => () => {};

export default function MeusLancamentos({ colheitas, usuarioId, usuarioNome }: { colheitas: ColheitaMin[]; usuarioId?: string; usuarioNome?: string | null }) {
  // "Hoje" vem do relógio do aparelho, não do servidor (que roda em UTC e,
  // depois das 21h, já estaria no dia seguinte). No servidor fica null.
  const hoje = useSyncExternalStore(semInscricao, () => diaLocal(new Date()), () => null);
  // Últimos 7 dias, de 6 dias atrás até hoje.
  const dias = useMemo(() => {
    if (!hoje) return [] as string[];
    const [a, m, d] = hoje.split("-").map(Number);
    const out: string[] = [];
    for (let i = 6; i >= 0; i--) out.push(diaLocal(new Date(a, m - 1, d - i)));
    return out;
  }, [hoje]);
  const [diaEscolhido, setDiaSel] = useState<string | null>(null);
  const diaSel = diaEscolhido && dias.includes(diaEscolhido) ? diaEscolhido : (hoje ?? "");

  const porDia = useMemo(() => {
    const m = new Map<string, { caixas: number; valor: number; n: number }>();
    for (const d of dias) m.set(d, { caixas: 0, valor: 0, n: 0 });
    if (!usuarioId) return m;
    for (const c of colheitas) {
      if (c.responsavelId !== usuarioId) continue;
      const t = m.get(c.data.slice(0, 10));
      if (!t) continue;
      t.caixas += c.quantidadeTotal;
      t.valor += (c.quantidadeTotal - c.descarte) * c.preco;
      t.n += 1;
    }
    return m;
  }, [colheitas, usuarioId, dias]);

  const sel = porDia.get(diaSel) ?? { caixas: 0, valor: 0, n: 0 };
  const semana = [...porDia.values()].reduce(
    (a, t) => ({ caixas: a.caixas + t.caixas, valor: a.valor + t.valor, n: a.n + t.n }),
    { caixas: 0, valor: 0, n: 0 },
  );
  const maxCaixas = Math.max(1, ...[...porDia.values()].map((t) => t.caixas));

  // Relatório do dia escolhido, em texto, para o WhatsApp.
  function enviarRelatorio() {
    if (!usuarioId || !diaSel) return;
    window.open(linkWhatsApp(null, textoRelatorioDia(colheitas, usuarioId, usuarioNome, diaSel)), "_blank");
  }
  const ehHoje = diaSel === hoje;
  const rotuloDia = !diaSel || ehHoje ? "Hoje" : `${DIAS[new Date(`${diaSel}T12:00:00`).getDay()]} ${diaSel.slice(8, 10)}/${diaSel.slice(5, 7)}`;

  const stat = (titulo: string, valor: string, cor: string) => (
    <div style={{ flex: "1 1 0", minWidth: 0, background: "#f9fafb", borderRadius: 10, padding: "8px 10px" }}>
      <div style={{ fontSize: 11, color: GRAY }}>{titulo}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: cor, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{valor}</div>
    </div>
  );

  return (
    <div style={{ background: "#fff", borderRadius: 12, padding: "12px 14px", boxShadow: "0 1px 4px rgba(0,0,0,0.07)", marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: NAVY }}>Seus lançamentos · {rotuloDia}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12, color: GRAY }}>
          <span>
            7 dias: <strong style={{ color: NAVY }}>{fmtQ(semana.caixas)} cx</strong> · <strong style={{ color: GREEN }}>{fmtR(semana.valor)}</strong>
          </span>
          {/* Relatório do dia escolhido pelo WhatsApp (discreto, sempre à mão). */}
          <button
            type="button"
            onClick={enviarRelatorio}
            disabled={!hoje}
            title={`Enviar relatório ${ehHoje ? "de hoje" : `de ${rotuloDia}`} pelo WhatsApp`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "3px 10px",
              borderRadius: 999,
              border: "1px solid #86efac",
              background: "#fff",
              color: "#15803d",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: 13, color: "#25d366" }} />
            Enviar relatório
          </button>
        </span>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        {stat("Caixas", fmtQ(sel.caixas), NAVY)}
        {stat("Valor", fmtR(sel.valor), GREEN)}
        {stat("Lançamentos", String(sel.n), NAVY)}
      </div>

      {/* Um botão por dia; a barrinha mostra o tamanho do dia. */}
      <div style={{ display: "flex", gap: 4 }}>
        {dias.map((d) => {
          const t = porDia.get(d)!;
          const ativo = d === diaSel;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDiaSel(d)}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                border: `1.5px solid ${ativo ? NAVY : "#e5e7eb"}`,
                background: ativo ? "#eef0f8" : "#fff",
                borderRadius: 8,
                padding: "5px 2px",
                cursor: "pointer",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 10, color: GRAY }}>{DIAS[new Date(`${d}T12:00:00`).getDay()]}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: NAVY, whiteSpace: "nowrap" }}>{d.slice(8, 10)}/{d.slice(5, 7)}</div>
              <div style={{ height: 3, background: "#f3f4f6", borderRadius: 2, margin: "3px 4px" }}>
                <div style={{ height: 3, width: `${(t.caixas / maxCaixas) * 100}%`, background: GREEN, borderRadius: 2 }} />
              </div>
              <div style={{ fontSize: 11, color: t.caixas > 0 ? NAVY : "#9ca3af", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{fmtQ(t.caixas)}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
