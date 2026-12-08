"use client";

import { useMemo, useSyncExternalStore } from "react";
import MeusLancamentos, { diaLocal, textoRelatorioDia, type ColheitaMin } from "./meus-lancamentos";
import { assinarFila, fotoDaFila, type LancamentoPendente } from "./fila-offline";
import { linkWhatsApp } from "@/lib/enviar-whatsapp";

// Aba Lançamentos NO CELULAR, com cara de aplicativo (Ideia A aprovada):
// início com o que a pessoa lançou hoje, botão "+ Lançar" sempre no mesmo
// canto e uma barra fixa embaixo (Início · Lançamentos · Relatórios · Conta).
// Só aparece em telas de até 767 px (globals.css); no computador nada muda.
// Em "Lançamentos" a lista completa de antes volta a aparecer (com busca e
// filtros), escondida nas outras abas.

export type AbaApp = "inicio" | "lista" | "relatorios" | "conta";

const NAVY = "#2d3561";
const GREEN = "#15803d";
const GRAY = "#5b6170";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const fmtR = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const fmtQ = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const hora = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "";
const semInscricao = () => () => {};

type ColheitaApp = ColheitaMin & { id: string; createdAt?: string };

export default function LancamentosApp({
  colheitas,
  usuarioId,
  usuarioNome,
  aba,
  setAba,
  onLancar,
  onRelatorioPessoa,
  onNotas,
}: {
  colheitas: ColheitaApp[];
  usuarioId?: string;
  usuarioNome?: string | null;
  aba: AbaApp;
  setAba: (a: AbaApp) => void;
  onLancar: () => void;
  onRelatorioPessoa: () => void;
  onNotas: () => void;
}) {
  // "Hoje" pelo relógio do aparelho (o servidor roda em UTC). No servidor: null.
  const hoje = useSyncExternalStore(semInscricao, () => diaLocal(new Date()), () => null);
  const foto = useSyncExternalStore(assinarFila, fotoDaFila, () => "");
  let pendentes: LancamentoPendente[] = [];
  try {
    pendentes = foto ? JSON.parse(foto) : [];
  } catch {
    pendentes = [];
  }

  const deHoje = useMemo(
    () =>
      !hoje || !usuarioId
        ? []
        : colheitas
            .filter((c) => c.responsavelId === usuarioId && c.data.slice(0, 10) === hoje)
            .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")),
    [colheitas, usuarioId, hoje],
  );
  const caixas = deHoje.reduce((s, c) => s + c.quantidadeTotal, 0);
  const valor = deHoje.reduce((s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco, 0);
  const dataLonga = hoje
    ? `${SEMANA[new Date(`${hoje}T12:00:00`).getDay()]}, ${Number(hoje.slice(8, 10))} de ${MESES[Number(hoje.slice(5, 7)) - 1]}`
    : "";
  const primeiroNome = (usuarioNome ?? "").trim().split(/\s+/)[0] || "";

  const enviarRelatorioHoje = () => {
    if (!usuarioId || !hoje) return;
    window.open(linkWhatsApp(null, textoRelatorioDia(colheitas, usuarioId, usuarioNome, hoje)), "_blank");
  };

  const itemNav = (id: AbaApp, rotulo: string, icone: React.ReactNode) => {
    const ativo = aba === id;
    return (
      <button
        type="button"
        onClick={() => setAba(id)}
        aria-current={ativo ? "page" : undefined}
        style={{
          flex: "1 1 0",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 3,
          background: "none",
          border: "none",
          cursor: "pointer",
          fontSize: 11,
          fontWeight: ativo ? 700 : 500,
          color: ativo ? NAVY : GRAY,
          fontFamily: "inherit",
        }}
      >
        {icone}
        {rotulo}
      </button>
    );
  };
  const traco = (ativo: boolean) => (ativo ? NAVY : GRAY);

  return (
    <div className="lanc-app">
      {aba === "inicio" && (
        <>
          <div style={{ background: NAVY, color: "#fff", borderRadius: 16, padding: "16px 16px 48px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <p style={{ margin: 0, fontSize: 13, color: "#c7cbe3" }}>{dataLonga}</p>
              <p style={{ margin: "3px 0 0", fontSize: 20, fontWeight: 700 }}>Olá{primeiroNome ? `, ${primeiroNome}` : ""}</p>
            </div>
            <div style={{ width: 38, height: 38, borderRadius: 11, background: "#5ab952", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
              {(primeiroNome[0] ?? "?").toUpperCase()}
            </div>
          </div>

          <div style={{ margin: "-36px 10px 0", background: "#fff", borderRadius: 14, padding: "12px 14px", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", position: "relative" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: NAVY }}>Lançado hoje</span>
              <button
                type="button"
                onClick={enviarRelatorioHoje}
                style={{ display: "flex", alignItems: "center", gap: 5, border: "1px solid #86efac", background: "#fff", color: GREEN, borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.5A9 9 0 1 1 21 12z" /></svg>
                Relatório
              </button>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              {[
                { t: "Caixas", v: fmtQ(caixas), c: NAVY },
                { t: "Lançamentos", v: String(deHoje.length), c: NAVY },
                { t: "Valor", v: fmtR(valor), c: GREEN },
              ].map((s) => (
                <div key={s.t} style={{ flex: "1 1 0", background: "#F7F8FA", borderRadius: 10, padding: "7px 9px", minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: GRAY }}>{s.t}</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: s.c, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "16px 2px 8px" }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: NAVY }}>Lançamentos de hoje</span>
            <button type="button" onClick={() => setAba("relatorios")} style={{ background: "none", border: "none", color: NAVY, fontSize: 12, fontWeight: 600, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>
              Ver semana
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {pendentes.map((p) => (
              <div key={p.id} style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 12, padding: "10px 12px", display: "flex", gap: 10, alignItems: "center" }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: "#ffedd5", color: "#c2410c", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#c2410c" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#1f2937" }}>{p.resumo}</div>
                  <div style={{ fontSize: 12, color: "#9a3412" }}>{p.erro ? `Não aceito: ${p.erro}` : "Guardado no celular · envia quando tiver sinal"}</div>
                </div>
              </div>
            ))}
            {deHoje.length === 0 && pendentes.length === 0 && (
              <div style={{ background: "#fff", borderRadius: 12, padding: "22px 16px", textAlign: "center", color: GRAY, fontSize: 13 }}>
                Nenhum lançamento seu hoje. Toque em <strong style={{ color: NAVY }}>+ Lançar</strong> para começar.
              </div>
            )}
            {deHoje.map((c) => (
              <div key={c.id} style={{ background: "#fff", borderRadius: 12, padding: "10px 12px", display: "flex", gap: 10, alignItems: "center" }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: "#eef7ee", color: GREEN, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flexShrink: 0, lineHeight: 1.1 }}>
                  <span style={{ fontSize: 14, fontWeight: 800 }}>{fmtQ(c.quantidadeTotal)}</span>
                  <span style={{ fontSize: 10 }}>cx</span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#1f2937", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.produtorNome ?? "—"}</div>
                  <div style={{ fontSize: 12, color: GRAY, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {c.produtoNome}
                    {c.parceiroNome ? ` · meeiro ${c.parceiroNome}` : ""}
                    {c.createdAt ? ` · ${hora(c.createdAt)}` : ""}
                  </div>
                </div>
                <span style={{ fontSize: 14, fontWeight: 700, color: GREEN, flexShrink: 0 }}>{fmtR((c.quantidadeTotal - c.descarte) * c.preco)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {aba === "relatorios" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <MeusLancamentos colheitas={colheitas} usuarioId={usuarioId} usuarioNome={usuarioNome} />
          <button
            type="button"
            onClick={onRelatorioPessoa}
            style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", background: "#fff", border: "none", borderRadius: 12, padding: "14px", cursor: "pointer", fontFamily: "inherit", boxShadow: "0 1px 4px rgba(0,0,0,0.07)" }}
          >
            <span style={{ width: 40, height: 40, borderRadius: 10, background: "#eef7ee", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.5A9 9 0 1 1 21 12z" /></svg>
            </span>
            <span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "#1f2937" }}>Relatório para produtor ou meeiro</span>
              <span style={{ display: "block", fontSize: 12, color: GRAY }}>Escolhe a pessoa e o período · vai como imagem</span>
            </span>
          </button>
          <button
            type="button"
            onClick={onNotas}
            style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", background: "#fff", border: "none", borderRadius: 12, padding: "14px", cursor: "pointer", fontFamily: "inherit", boxShadow: "0 1px 4px rgba(0,0,0,0.07)" }}
          >
            <span style={{ width: 40, height: 40, borderRadius: 10, background: "#eef0f8", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={NAVY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></svg>
            </span>
            <span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "#1f2937" }}>Notas de lançamento</span>
              <span style={{ display: "block", fontSize: 12, color: GRAY }}>Ver e imprimir as notas</span>
            </span>
          </button>
        </div>
      )}

      {aba === "conta" && (
        <div style={{ background: "#fff", borderRadius: 12, padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "#5ab952", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 18 }}>
              {(primeiroNome[0] ?? "?").toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#1f2937" }}>{usuarioNome || "Usuário"}</div>
              <div style={{ fontSize: 12, color: GRAY }}>Do Campo Alimentos</div>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: GRAY, lineHeight: 1.5 }}>
            Dica: no menu do navegador, toque em <strong>Adicionar à tela inicial</strong> para abrir o sistema como um aplicativo.
          </p>
          <form action="/api/auth/logout" method="POST">
            <button type="submit" style={{ width: "100%", height: 46, borderRadius: 10, border: "1.5px solid #fecaca", background: "#fff", color: "#b91c1c", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              Sair da conta
            </button>
          </form>
        </div>
      )}

      {aba !== "conta" && (
        <button
          type="button"
          onClick={onLancar}
          className="lanc-app-fab"
          style={{ position: "fixed", right: 16, bottom: 84, zIndex: 45, display: "flex", alignItems: "center", gap: 8, background: NAVY, color: "#fff", border: "none", borderRadius: 999, padding: "13px 20px", fontSize: 15, fontWeight: 700, boxShadow: "0 6px 18px rgba(45,53,97,0.35)", cursor: "pointer", fontFamily: "inherit" }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          Lançar
        </button>
      )}

      <nav
        aria-label="Menu do celular"
        style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 46, background: "#fff", borderTop: "1px solid #e5e7eb", height: 64, paddingBottom: "env(safe-area-inset-bottom)", display: "flex" }}
      >
        {itemNav("inicio", "Início",
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={traco(aba === "inicio")} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>)}
        {itemNav("lista", "Lançamentos",
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={traco(aba === "lista")} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>)}
        {itemNav("relatorios", "Relatórios",
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={traco(aba === "relatorios")} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></svg>)}
        {itemNav("conta", "Conta",
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={traco(aba === "conta")} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>)}
      </nav>
    </div>
  );
}
