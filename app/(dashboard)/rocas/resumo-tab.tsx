"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// Aba "Resumo" do Controle de Roça: quanto morango ENTROU (lançamentos) e
// quanto SAIU (vendas do PDV + pedidos), com preço médio de compra e de venda,
// por dia, semana ou mês. Os números vêm prontos de /api/rocas/resumo.

const NAVY = "#2d3561";
const GREEN = "#16a34a";
const BLUE = "#2563eb";
const ORANGE = "#ea580c";
const PINK = "#e8255a";
const GRAY = "#6b7280";

type Periodo = "dia" | "semana" | "mes";
type Totais = {
  entradaQtd: number; descarte: number; compraValor: number; nLanc: number;
  vendaQtd: number; vendaValor: number; nVendas: number;
};
type ProdutoResumo = { id: string; nome: string; unidade: string; morango: boolean };
type Lancamento = { id: string; produtoId: string; produtor: string; meeiro: string | null; nrDoc: string | null; quantidade: number; descarte: number; preco: number; custo: number };
type Venda = { id: string; produtoId: string; numero: number; tipo: string; cliente: string; produto: string; quantidade: number; valorUnit: number; total: number };
type Resposta = {
  periodo: Periodo; inicio: string; fim: string;
  produtos: ProdutoResumo[];
  dias: { data: string; produtos: Record<string, Totais> }[];
  detalhes: { lancamentos: Lancamento[]; vendas: Venda[] } | null;
};

const CHAVE_SELECAO = "rocas-resumo-produtos";
const vazio = (): Totais => ({ entradaQtd: 0, descarte: 0, compraValor: 0, nLanc: 0, vendaQtd: 0, vendaValor: 0, nVendas: 0 });
const somar = (a: Totais, b: Totais): Totais => ({
  entradaQtd: a.entradaQtd + b.entradaQtd, descarte: a.descarte + b.descarte,
  compraValor: a.compraValor + b.compraValor, nLanc: a.nLanc + b.nLanc,
  vendaQtd: a.vendaQtd + b.vendaQtd, vendaValor: a.vendaValor + b.vendaValor, nVendas: a.nVendas + b.nVendas,
});
const media = (valor: number, qtd: number) => (qtd > 0 ? valor / qtd : null);

const fmtR = (v: number | null) => v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtQ = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const UNIDADE: Record<string, string> = { CAIXA: "cx", KG: "kg", UNIDADE: "un", SACO: "sc", LITRO: "L", DUZIA: "dz", FARDO: "fd" };
const un = (u: string) => UNIDADE[u] ?? u.toLowerCase();

// Datas como AAAA-MM-DD de calendário (sem fuso) — o mesmo dia que foi lançado.
function hojeBR() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const paraData = (s: string) => new Date(`${s}T12:00:00Z`);
const deData = (d: Date) => d.toISOString().slice(0, 10);
function mover(ref: string, periodo: Periodo, passo: number) {
  const d = paraData(ref);
  if (periodo === "dia") d.setUTCDate(d.getUTCDate() + passo);
  else if (periodo === "semana") d.setUTCDate(d.getUTCDate() + 7 * passo);
  else { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + passo); }
  return deData(d);
}
const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const dma = (s: string) => `${dm(s)}/${s.slice(0, 4)}`;
function rotuloPeriodo(r: { periodo: Periodo; inicio: string; fim: string }) {
  if (r.periodo === "dia") return `${DIAS_SEMANA[paraData(r.inicio).getUTCDay()]}, ${dma(r.inicio)}`;
  if (r.periodo === "semana") return `Semana de ${dm(r.inicio)} a ${dma(r.fim)}`;
  return `${MESES[Number(r.inicio.slice(5, 7)) - 1]} de ${r.inicio.slice(0, 4)}`;
}
function diasEntre(inicio: string, fim: string) {
  const out: string[] = [];
  const d = paraData(inicio);
  while (deData(d) <= fim) { out.push(deData(d)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

const card: React.CSSProperties = { background: "#fff", borderRadius: 14, padding: "16px 18px", boxShadow: "0 2px 8px rgba(0,0,0,0.06)" };
const th: React.CSSProperties = { padding: "10px 10px", textAlign: "right", fontSize: 11, fontWeight: 700, color: GRAY, textTransform: "uppercase", letterSpacing: "0.4px", whiteSpace: "nowrap", borderBottom: "1.5px solid #e5e7eb" };
const td: React.CSSProperties = { padding: "10px 10px", textAlign: "right", fontSize: 13, color: NAVY, whiteSpace: "nowrap", borderBottom: "1px solid #f3f4f6" };

export default function ResumoTab() {
  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const [ref, setRef] = useState(hojeBR);
  const [dados, setDados] = useState<Resposta | null>(null);
  // Qual período já respondeu (com dados ou erro): enquanto não for o atual, está carregando.
  const [respondido, setRespondido] = useState<{ chave: string; erro: string } | null>(null);
  // Produtos escolhidos, lembrados neste navegador. null = só os morangos.
  const [selecao, setSelecao] = useState<string[] | null>(() => {
    try {
      const salvo = typeof window !== "undefined" ? localStorage.getItem(CHAVE_SELECAO) : null;
      return salvo ? (JSON.parse(salvo) as string[]) : null;
    } catch { return null; }
  });
  const [pickerAberto, setPickerAberto] = useState(false);
  const [mediasAbertas, setMediasAbertas] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const escolher = (v: string[] | null) => {
    setSelecao(v);
    try {
      if (v === null) localStorage.removeItem(CHAVE_SELECAO);
      else localStorage.setItem(CHAVE_SELECAO, JSON.stringify(v));
    } catch { /* ignora */ }
  };

  const chaveAtual = `${periodo}|${ref}`;
  const carregando = respondido?.chave !== chaveAtual;
  const erro = !carregando ? respondido?.erro ?? "" : "";

  useEffect(() => {
    let cancelado = false;
    const chave = `${periodo}|${ref}`;
    fetch(`/api/rocas/resumo?periodo=${periodo}&ref=${ref}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Erro ao carregar o resumo");
        return d as Resposta;
      })
      .then((d) => { if (!cancelado) { setDados(d); setRespondido({ chave, erro: "" }); } })
      .catch((e: Error) => { if (!cancelado) setRespondido({ chave, erro: e.message }); });
    return () => { cancelado = true; };
  }, [periodo, ref]);

  useEffect(() => {
    if (!pickerAberto) return;
    const fechar = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerAberto(false);
    };
    document.addEventListener("mousedown", fechar);
    return () => document.removeEventListener("mousedown", fechar);
  }, [pickerAberto]);

  const produtos = useMemo(() => dados?.produtos ?? [], [dados]);
  const morangos = useMemo(() => produtos.filter((p) => p.morango).map((p) => p.id), [produtos]);
  // Sem escolha salva: os produtos com "morango" no nome (ou todos, se nenhum tiver).
  const ativos = useMemo(() => {
    const base = selecao ?? (morangos.length > 0 ? morangos : produtos.map((p) => p.id));
    return new Set(base);
  }, [selecao, morangos, produtos]);

  const porProduto = useMemo(() => {
    const m = new Map<string, Totais>();
    for (const d of dados?.dias ?? []) {
      for (const [id, t] of Object.entries(d.produtos)) m.set(id, somar(m.get(id) ?? vazio(), t));
    }
    return m;
  }, [dados]);

  const total = useMemo(() => {
    let t = vazio();
    for (const [id, v] of porProduto) if (ativos.has(id)) t = somar(t, v);
    return t;
  }, [porProduto, ativos]);

  const porDia = useMemo(() => {
    if (!dados) return [];
    const mapa = new Map(dados.dias.map((d) => [d.data, d.produtos]));
    return diasEntre(dados.inicio, dados.fim).map((data) => {
      let t = vazio();
      for (const [id, v] of Object.entries(mapa.get(data) ?? {})) if (ativos.has(id)) t = somar(t, v);
      return { data, t };
    });
  }, [dados, ativos]);

  const linhasProduto = produtos
    .filter((p) => ativos.has(p.id) && porProduto.has(p.id))
    .map((p) => ({ p, t: porProduto.get(p.id)! }));
  const unidadesSel = new Set(produtos.filter((p) => ativos.has(p.id)).map((p) => p.unidade));
  const unidade = unidadesSel.size === 1 ? un([...unidadesSel][0]) : "un.";

  const compraMedia = media(total.compraValor, total.entradaQtd);
  const vendaMedia = media(total.vendaValor, total.vendaQtd);
  const margem = compraMedia != null && vendaMedia != null ? vendaMedia - compraMedia : null;
  const diferenca = total.entradaQtd - total.vendaQtd;

  const nomeSelecao = selecao === null
    ? (morangos.length > 0 ? `Todos os morangos (${morangos.length})` : "Todos os produtos")
    : ativos.size === produtos.length ? "Todos os produtos" : `${ativos.size} produto${ativos.size === 1 ? "" : "s"}`;

  const alternarProduto = (id: string) => {
    const novo = new Set(ativos);
    if (novo.has(id)) novo.delete(id); else novo.add(id);
    escolher([...novo]);
  };

  const kpis = [
    { titulo: "Entrou", valor: `${fmtQ(total.entradaQtd)} ${unidade}`, sub: `${total.nLanc} lançamento${total.nLanc === 1 ? "" : "s"}${total.descarte > 0 ? ` · ${fmtQ(total.descarte)} de descarte` : ""}`, cor: GREEN },
    { titulo: "Vendido", valor: `${fmtQ(total.vendaQtd)} ${unidade}`, sub: `${total.nVendas} ite${total.nVendas === 1 ? "m" : "ns"} vendidos (PDV + Pedidos)`, cor: BLUE },
    {
      titulo: "Entrou − Vendido",
      valor: `${diferenca > 0 ? "+" : ""}${fmtQ(diferenca)} ${unidade}`,
      sub: Math.abs(diferenca) < 0.005 ? "Bateu: tudo o que entrou foi vendido" : diferenca > 0 ? "Entrou mais do que foi vendido" : "Foi vendido mais do que entrou",
      cor: Math.abs(diferenca) < 0.005 ? GREEN : diferenca > 0 ? ORANGE : PINK,
    },
    { titulo: "Comprado (pago ao produtor)", valor: fmtR(total.compraValor), sub: `Média ${fmtR(compraMedia)} / ${unidade}`, cor: ORANGE },
    { titulo: "Vendido (R$)", valor: fmtR(total.vendaValor), sub: `Média ${fmtR(vendaMedia)} / ${unidade}`, cor: BLUE },
    { titulo: "Margem média", valor: margem == null ? "—" : `${fmtR(margem)} / ${unidade}`, sub: "Preço médio de venda − de compra", cor: margem != null && margem < 0 ? PINK : NAVY },
  ];

  const botaoPeriodo = (p: Periodo, rotulo: string) => (
    <button key={p} type="button" onClick={() => setPeriodo(p)}
      style={{ padding: "8px 16px", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 600,
        background: periodo === p ? NAVY : "transparent", color: periodo === p ? "#fff" : GRAY }}>
      {rotulo}
    </button>
  );
  const seta = (passo: number) => (
    <button type="button" onClick={() => setRef(mover(ref, periodo, passo))} aria-label={passo < 0 ? "Anterior" : "Próximo"}
      style={{ width: 34, height: 34, borderRadius: 8, border: "1.5px solid #e5e7eb", background: "#fff", cursor: "pointer", color: NAVY, fontSize: 16, fontWeight: 700 }}>
      {passo < 0 ? "‹" : "›"}
    </button>
  );

  const detalhes = dados?.detalhes;
  const nomeProduto = (id: string) => produtos.find((p) => p.id === id)?.nome ?? "—";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Filtros */}
      <div style={{ ...card, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", background: "#f3f4f6", borderRadius: 10, padding: 3 }}>
          {botaoPeriodo("dia", "Dia")}
          {botaoPeriodo("semana", "Semana")}
          {botaoPeriodo("mes", "Mês")}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {seta(-1)}
          <input type="date" value={ref} onChange={(e) => e.target.value && setRef(e.target.value)}
            style={{ padding: "7px 10px", border: "1.5px solid #e5e7eb", borderRadius: 8, fontSize: 13, color: NAVY }} />
          {seta(1)}
          <button type="button" onClick={() => setRef(hojeBR())}
            style={{ padding: "7px 12px", border: "1.5px solid #e5e7eb", borderRadius: 8, background: "#fff", cursor: "pointer", fontSize: 12, color: NAVY, fontWeight: 600 }}>
            Hoje
          </button>
        </div>

        <div ref={pickerRef} style={{ position: "relative", marginLeft: "auto" }}>
          <button type="button" onClick={() => setPickerAberto((v) => !v)}
            style={{ padding: "8px 14px", border: `1.5px solid ${NAVY}`, borderRadius: 8, background: "#fff", cursor: "pointer", fontSize: 13, color: NAVY, fontWeight: 600 }}>
            Produtos: {nomeSelecao} ▾
          </button>
          {pickerAberto && (
            <div style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 60, width: 300, maxWidth: "85vw", background: "#fff", borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,0.18)", padding: 12 }}>
              <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
                <button type="button" onClick={() => escolher(null)} style={chip}>Só morangos</button>
                <button type="button" onClick={() => escolher(produtos.map((p) => p.id))} style={chip}>Todos</button>
                <button type="button" onClick={() => escolher([])} style={chip}>Nenhum</button>
              </div>
              <div style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
                {produtos.length === 0 && <p style={{ fontSize: 12, color: GRAY, margin: 4 }}>Nenhum produto com movimento neste período.</p>}
                {produtos.map((p) => (
                  <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 6px", borderRadius: 6, cursor: "pointer", fontSize: 13, color: NAVY }}>
                    <input type="checkbox" checked={ativos.has(p.id)} onChange={() => alternarProduto(p.id)} style={{ width: 15, height: 15, accentColor: GREEN }} />
                    <span style={{ flex: 1 }}>{p.nome}</span>
                    <span style={{ fontSize: 11, color: GRAY }}>{un(p.unidade)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: NAVY }}>{dados ? rotuloPeriodo(dados) : "Resumo"}</h3>
        {carregando && <span style={{ fontSize: 12, color: GRAY }}>Carregando…</span>}
        {unidadesSel.size > 1 && (
          <span style={{ fontSize: 12, color: ORANGE }}>Atenção: os produtos escolhidos têm unidades diferentes ({[...unidadesSel].map(un).join(", ")}) e estão sendo somados juntos.</span>
        )}
      </div>
      {erro && <p style={{ margin: 0, color: PINK, fontSize: 13 }}>{erro}</p>}

      {/* Cartões */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12, opacity: carregando ? 0.6 : 1 }}>
        {kpis.map((k) => (
          <div key={k.titulo} style={{ ...card, borderTop: `4px solid ${k.cor}` }}>
            <p style={{ margin: 0, fontSize: 12, color: GRAY }}>{k.titulo}</p>
            <p className="kpi-val" style={{ margin: "4px 0 2px", fontSize: 22, fontWeight: 700, color: k.cor, wordBreak: "break-word" }}>{k.valor}</p>
            <p style={{ margin: 0, fontSize: 11, color: GRAY }}>{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Preço médio por morango (abre e fecha) */}
      <div style={card}>
        <button type="button" onClick={() => setMediasAbertas((v) => !v)}
          style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left", flexWrap: "wrap" }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: NAVY }}>Preço médio dos morangos</span>
          <span style={{ fontSize: 13, color: BLUE, fontWeight: 600 }}>Venda {fmtR(vendaMedia)} / {unidade}</span>
          <span style={{ fontSize: 13, color: ORANGE, fontWeight: 600 }}>Compra {fmtR(compraMedia)} / {unidade}</span>
          <span style={{ marginLeft: "auto", fontSize: 12, color: GRAY }}>{mediasAbertas ? "Fechar ▴" : "Ver cada produto ▾"}</span>
        </button>
        {mediasAbertas && (
          <div style={{ overflowX: "auto", marginTop: 14 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: "left" }}>Produto</th>
                  <th style={th}>Entrou</th>
                  <th style={th}>Vendido</th>
                  <th style={th}>Entrou − Vendido</th>
                  <th style={th}>Média compra</th>
                  <th style={th}>Média venda</th>
                  <th style={th}>Margem</th>
                </tr>
              </thead>
              <tbody>
                {linhasProduto.length === 0 && (
                  <tr><td colSpan={7} style={{ ...td, textAlign: "center", color: GRAY }}>Nenhum movimento dos produtos escolhidos neste período.</td></tr>
                )}
                {linhasProduto.map(({ p, t }) => {
                  const mc = media(t.compraValor, t.entradaQtd);
                  const mv = media(t.vendaValor, t.vendaQtd);
                  const dif = t.entradaQtd - t.vendaQtd;
                  return (
                    <tr key={p.id}>
                      <td style={{ ...td, textAlign: "left", fontWeight: 600 }}>{p.nome}</td>
                      <td style={td}>{fmtQ(t.entradaQtd)} {un(p.unidade)}</td>
                      <td style={td}>{fmtQ(t.vendaQtd)} {un(p.unidade)}</td>
                      <td style={{ ...td, color: Math.abs(dif) < 0.005 ? GREEN : dif > 0 ? ORANGE : PINK, fontWeight: 600 }}>{dif > 0 ? "+" : ""}{fmtQ(dif)}</td>
                      <td style={td}>{fmtR(mc)}</td>
                      <td style={td}>{fmtR(mv)}</td>
                      <td style={{ ...td, color: mc != null && mv != null && mv - mc < 0 ? PINK : NAVY }}>{mc != null && mv != null ? fmtR(mv - mc) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Semana / mês: um dia por linha */}
      {periodo !== "dia" && (
        <div style={card}>
          <p style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700, color: NAVY }}>Dia a dia</p>
          <p style={{ margin: "0 0 10px", fontSize: 12, color: GRAY }}>Cada dia mostra o que foi lançado naquela data. Clique num dia para ver os lançamentos e as vendas dele.</p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: "left" }}>Dia</th>
                  <th style={th}>Entrou</th>
                  <th style={th}>Descarte</th>
                  <th style={th}>Vendido</th>
                  <th style={th}>Entrou − Vendido</th>
                  <th style={th}>Média compra</th>
                  <th style={th}>Média venda</th>
                </tr>
              </thead>
              <tbody>
                {porDia.map(({ data, t }) => {
                  const dif = t.entradaQtd - t.vendaQtd;
                  const semMov = t.nLanc === 0 && t.nVendas === 0;
                  return (
                    <tr key={data} onClick={() => { setPeriodo("dia"); setRef(data); }}
                      style={{ cursor: "pointer", opacity: semMov ? 0.45 : 1 }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#f9fafb")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                      <td style={{ ...td, textAlign: "left", fontWeight: 600 }}>{DIAS_SEMANA[paraData(data).getUTCDay()].slice(0, 3)} {dm(data)}</td>
                      <td style={td}>{fmtQ(t.entradaQtd)}</td>
                      <td style={td}>{t.descarte > 0 ? fmtQ(t.descarte) : "—"}</td>
                      <td style={td}>{fmtQ(t.vendaQtd)}</td>
                      <td style={{ ...td, color: semMov ? GRAY : Math.abs(dif) < 0.005 ? GREEN : dif > 0 ? ORANGE : PINK, fontWeight: 600 }}>{dif > 0 ? "+" : ""}{fmtQ(dif)}</td>
                      <td style={td}>{fmtR(media(t.compraValor, t.entradaQtd))}</td>
                      <td style={td}>{fmtR(media(t.vendaValor, t.vendaQtd))}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td style={{ ...td, textAlign: "left", fontWeight: 800, borderTop: "1.5px solid #e5e7eb" }}>Total</td>
                  <td style={{ ...td, fontWeight: 800, borderTop: "1.5px solid #e5e7eb" }}>{fmtQ(total.entradaQtd)}</td>
                  <td style={{ ...td, fontWeight: 800, borderTop: "1.5px solid #e5e7eb" }}>{total.descarte > 0 ? fmtQ(total.descarte) : "—"}</td>
                  <td style={{ ...td, fontWeight: 800, borderTop: "1.5px solid #e5e7eb" }}>{fmtQ(total.vendaQtd)}</td>
                  <td style={{ ...td, fontWeight: 800, borderTop: "1.5px solid #e5e7eb" }}>{diferenca > 0 ? "+" : ""}{fmtQ(diferenca)}</td>
                  <td style={{ ...td, fontWeight: 800, borderTop: "1.5px solid #e5e7eb" }}>{fmtR(compraMedia)}</td>
                  <td style={{ ...td, fontWeight: 800, borderTop: "1.5px solid #e5e7eb" }}>{fmtR(vendaMedia)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dia: cada lançamento e cada venda, como foram registrados */}
      {periodo === "dia" && detalhes && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 14 }}>
          <div style={card}>
            <p style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700, color: GREEN }}>Lançamentos do dia (entrou)</p>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 480 }}>
                <thead>
                  <tr>
                    <th style={{ ...th, textAlign: "left" }}>Produtor</th>
                    <th style={{ ...th, textAlign: "left" }}>Produto</th>
                    <th style={th}>Qtd.</th>
                    <th style={th}>Desc.</th>
                    <th style={th}>Preço</th>
                    <th style={th}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detalhes.lancamentos.filter((l) => ativos.has(l.produtoId)).map((l) => (
                    <tr key={l.id}>
                      <td style={{ ...td, textAlign: "left" }}>
                        {l.produtor}
                        {(l.meeiro || l.nrDoc) && <span style={{ display: "block", fontSize: 11, color: GRAY }}>{[l.meeiro && `Meeiro: ${l.meeiro}`, l.nrDoc && `Doc ${l.nrDoc}`].filter(Boolean).join(" · ")}</span>}
                      </td>
                      <td style={{ ...td, textAlign: "left" }}>{nomeProduto(l.produtoId)}</td>
                      <td style={td}>{fmtQ(l.quantidade)}</td>
                      <td style={td}>{l.descarte > 0 ? fmtQ(l.descarte) : "—"}</td>
                      <td style={td}>{fmtR(l.quantidade > l.descarte ? l.custo / (l.quantidade - l.descarte) : l.preco)}</td>
                      <td style={td}>{fmtR(l.custo)}</td>
                    </tr>
                  ))}
                  {detalhes.lancamentos.filter((l) => ativos.has(l.produtoId)).length === 0 && (
                    <tr><td colSpan={6} style={{ ...td, textAlign: "center", color: GRAY }}>Nenhum lançamento neste dia.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div style={card}>
            <p style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700, color: BLUE }}>Vendas do dia (saiu)</p>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 480 }}>
                <thead>
                  <tr>
                    <th style={{ ...th, textAlign: "left" }}>Venda</th>
                    <th style={{ ...th, textAlign: "left" }}>Produto</th>
                    <th style={th}>Qtd.</th>
                    <th style={th}>Preço</th>
                    <th style={th}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detalhes.vendas.filter((v) => ativos.has(v.produtoId)).map((v) => (
                    <tr key={v.id}>
                      <td style={{ ...td, textAlign: "left" }}>
                        {v.tipo === "PDV" ? "PDV" : "Pedido"} #{v.numero}
                        <span style={{ display: "block", fontSize: 11, color: GRAY }}>{v.cliente}</span>
                      </td>
                      <td style={{ ...td, textAlign: "left" }}>{v.produto}</td>
                      <td style={td}>{fmtQ(v.quantidade)}</td>
                      <td style={td}>{fmtR(v.valorUnit)}</td>
                      <td style={td}>{fmtR(v.total)}</td>
                    </tr>
                  ))}
                  {detalhes.vendas.filter((v) => ativos.has(v.produtoId)).length === 0 && (
                    <tr><td colSpan={5} style={{ ...td, textAlign: "center", color: GRAY }}>Nenhuma venda neste dia.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const chip: React.CSSProperties = { padding: "5px 10px", borderRadius: 14, border: "1.5px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", fontSize: 12, color: NAVY, fontWeight: 600 };
