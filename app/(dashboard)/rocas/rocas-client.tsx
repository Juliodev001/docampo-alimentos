"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlus,
  faXmark,
  faPenToSquare,
  faTrash,
  faChevronRight,
  faLeaf,
  faCalendarDays,
  faClipboardList,
  faBox,
  faCircleCheck,
  faChartBar,
  faUsers,
  faArrowTrendUp,
  faDollarSign,
  faFileLines,
  faArrowRight,
  faArrowUpRightFromSquare,
  faChevronDown,
  faMagnifyingGlass,
  faFilter,
  faEllipsisH,
} from "@fortawesome/free-solid-svg-icons";
import { useToast } from "@/components/toast";
import { arredondarCaixas, calcularFechamento, dividirColheita, precoDoMeeiro, precoDoProdutor } from "@/lib/fechamento-calc";
import { comPrecosEditados, precosParaEnviar, temPrecoInvalido, type PrecosEditados } from "@/lib/precos-fechamento";
import PrecosFechamento from "@/components/precos-fechamento";
import { hojeISO } from "@/lib/utils";
import SelectBusca from "@/components/select-busca";
import ResumoTab from "./resumo-tab";
import MeusLancamentos from "./meus-lancamentos";
import LancamentosApp, { type AbaApp } from "./lancamentos-app";
import RelatorioLancamentos from "./relatorio-lancamentos";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import FilaOffline from "./fila-offline-aviso";
import { guardarNaFila, ehFalhaDeRede } from "./fila-offline";
import { normalizarNota, mensagemNotaRepetida } from "@/lib/nota-lancamento";
import { EMPRESA_NOME } from "@/lib/empresa";

const GREEN = "#5ab952";
const NAVY = "#2d3561";
const PINK = "#e8255a";
const ORANGE = "#e87320";
const BLUE = "#3b82f6";
const TEAL = "#14b8a6";
const PURPLE = "#a855f7";
const BG = "#f4f6f9";

type Registro = {
  id: string;
  data: string;
  tipo: string;
  descricao: string;
  custo: number;
};

type Roca = {
  id: string;
  codigo: string | null;
  nome: string;
  area: number | null;
  localizacao: string | null;
  mudasPlantadas: number | null;
  cultura: string | null;
  status: string;
  dataPlantio: string | null;
  dataColheita: string | null;
  observacao: string | null;
  createdAt: string;
  produtor: { id: string; nome: string; codigo: string | null } | null;
  registros: Registro[];
};

type ParceiroEmbed = {
  id: string;
  codigo: string | null;
  nome: string;
  nomeFantasia: string | null;
  cpf: string | null;
  chavePix: string | null;
  percentual: number;
  valorEmba: number;
  endereco: string | null;
  telefone: string | null;
};

type Produtor = {
  id: string;
  codigo: string | null;
  nome: string;
  tipo: string;
  cpf: string | null;
  cnpj: string | null;
  inscricaoEstadual: string | null;
  telefone: string | null;
  endereco: string | null;
  parceiros: ParceiroEmbed[];
};

type Colheita = {
  id: string;
  data: string;
  rocaId: string | null;
  rocaNome: string | null;
  rocaCodigo: string | null;
  produtoId: string;
  produtoNome: string;
  produtorId: string | null;
  produtorNome: string | null;
  parceiroId: string | null;
  parceiroNome: string | null;
  parceiroCodigo: string | null;
  quantidadeTotal: number;
  preco: number;
  /** Preço da caixa acertado no fechamento (null = vale o do lançamento). */
  precoProdutor?: number | null;
  precoMeeiro?: number | null;
  percParceiro: number;
  qualidade: string | null;
  nrDoc: string | null;
  descarte: number;
  bandeja: number;
  /** Quem lançou — usado no painel "Seus lançamentos". */
  responsavelId?: string | null;
  /** Quando o lançamento foi registrado (data e hora). */
  createdAt?: string;
};

type ParceiroProp = {
  id: string;
  codigo: string | null;
  nome: string;
  nomeFantasia: string | null;
  cpf: string | null;
  chavePix: string | null;
  percentual: number;
  valorEmba: number;
  endereco: string | null;
  telefone: string | null;
  produtorId: string;
  produtorNome: string;
  produtorCodigo: string | null;
};

type Produto = {
  id: string;
  nome: string;
  sku: string | null;
  unidade: string;
  preco: number;
  precoVenda: number;
  estoqueMinimo: number;
  estoqueMaximo: number;
};

const TIPO_LABELS: Record<string, string> = {
  PLANTIO: "Plantio",
  ADUBACAO: "Adubação",
  IRRIGACAO: "Irrigação",
  DEFENSIVO: "Defensivo",
  COLHEITA: "Colheita",
  OUTRO: "Outro",
};
const TIPO_COLORS: Record<string, string> = {
  PLANTIO: GREEN,
  ADUBACAO: "#7c9a5e",
  IRRIGACAO: BLUE,
  DEFENSIVO: ORANGE,
  COLHEITA: NAVY,
  OUTRO: "#8b9dc3",
};
const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "resumo", label: "Resumo" },
  { id: "produtores", label: "Produtores" },
  { id: "rocas", label: "Roças" },
  { id: "meeiros", label: "Meeiros" },
  { id: "produtos", label: "Produtos" },
  { id: "lancamentos", label: "Lançamentos" },
  { id: "pagamento", label: "Pagamento Meeiros" },
  { id: "pagamento-produtor", label: "Pagamento Produtor" },
  { id: "notas", label: "Notas de lançamento" },
];
const CHART_COLORS = [NAVY, PINK, BLUE, ORANGE, GREEN, TEAL, PURPLE];
const UNIDADES = ["CAIXA", "KG", "UNIDADE", "SACO", "LITRO", "DUZIA", "FARDO"];

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "—";
const fmtCurrency = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtNum = (v: number, dec = 1) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: dec });
const since = (iso: string) => {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
};

/**
 * Período de um fechamento já gravado, em "YYYY-MM-DD".
 */
type PeriodoFechado = { ini: string; fim: string };

/**
 * Acha o fechamento que já cobre o dia. Um fechamento paga tudo que cai dentro
 * do seu período — o recibo e o cálculo puxam as colheitas por intervalo, não
 * pelos dias clicados no calendário —, então qualquer dia entre início e fim já
 * está acertado e não pode entrar num fechamento novo.
 */
const fechamentoDoDia = (periodos: PeriodoFechado[], ds: string) =>
  periodos.find((p) => ds >= p.ini && ds <= p.fim) ?? null;

/**
 * Agrupa por mês os dias com lançamento em aberto (chaves "YYYY-MM-DD"). O
 * calendário mostra um mês por vez, então sem esta lista os dias marcados em
 * outros meses ficam invisíveis e parecem não existir.
 */
const mesesComAberto = (dias: Set<string>) => {
  const porMes = new Map<string, number>();
  for (const ds of dias) porMes.set(ds.slice(0, 7), (porMes.get(ds.slice(0, 7)) ?? 0) + 1);
  return [...porMes.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([ym, qtd]) => {
      const [ano, mes] = ym.split("-").map(Number);
      return {
        ym,
        year: ano,
        month: mes - 1,
        qtd,
        label: new Date(ano, mes - 1).toLocaleDateString("pt-BR", {
          month: "short",
          year: "numeric",
        }),
      };
    });
};

type RelatorioPreviewData = {
  prodNome: string;
  prodCodigo: string | null;
  inscricaoEstadual: string | null;
  periodoStr: string;
  colheitas: Colheita[];
  totalQtd: number;
  totalRepasseProdutor: number;
  descEmb: number;
  outrasDeducoes: number;
  valesAbertos: number;
  abatimEmprestimo: number;
  valorRecebido: number;
  meeiros: {
    nome: string;
    percentual: number;
    valorMeeiro: number;
    valorProdutor: number;
  }[];
};

function buildRelatorioProdutor(
  prod: {
    nome: string;
    codigo: string | null;
    inscricaoEstadual?: string | null;
    parceiros: { id: string; nome: string; percentual: number }[];
  },
  colheitasPeriodo: Colheita[],
  deducoes: {
    combustivel: number;
    bandejaEmbalagem: number;
    valesDinheiro: number;
    creditos: number;
    debitosAnteriores: number;
  },
  valesAbertos: number,
  abatimEmprestimo: number,
  periodoStr: string,
): RelatorioPreviewData {
  const calc = calcularFechamento(colheitasPeriodo, deducoes, abatimEmprestimo);
  const totalQtd = calc.totalCaixas;
  const donoBruto = calc.produtor.bruto;
  const fatorProdutor = calc.produtor.fracaoDeducao;
  const descEmb = deducoes.bandejaEmbalagem * fatorProdutor;
  // `valesDinheiro` são os vales lançados como custo do período — entram no
  // rateio. Os vales vinculados ao fechamento vêm em `abatimEmprestimo`, que é
  // descontado à parte; são coisas diferentes e nunca o mesmo valor.
  const outrasDeducoes =
    (deducoes.combustivel +
      deducoes.valesDinheiro +
      deducoes.creditos +
      deducoes.debitosAnteriores) *
    fatorProdutor;
  const valorRecebido = calc.produtor.liquido;

  const meeiros = prod.parceiros.map((p) => {
    const parte = calc.meeiros.find((m) => m.parceiroId === p.id);
    return {
      nome: p.nome,
      percentual: p.percentual,
      valorMeeiro: parte?.liquido ?? 0,
      valorProdutor: parte?.produtorLiquido ?? 0,
    };
  });

  return {
    prodNome: prod.nome,
    prodCodigo: prod.codigo,
    inscricaoEstadual: prod.inscricaoEstadual ?? null,
    periodoStr,
    colheitas: colheitasPeriodo,
    totalQtd,
    totalRepasseProdutor: donoBruto,
    descEmb,
    outrasDeducoes,
    valesAbertos,
    abatimEmprestimo,
    valorRecebido,
    meeiros,
  };
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  border: "1.5px solid #e5e7eb",
  borderRadius: 8,
  padding: "9px 12px",
  fontSize: 14,
  color: "#111827",
  outline: "none",
  boxSizing: "border-box",
  background: "#fff",
};
// Rótulos do modal "Novo Lançamento de Produção" (campos numerados na ordem).
const lancLbl: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  fontSize: 13,
  fontWeight: 700,
  color: NAVY,
  marginBottom: 5,
};
const lancNum: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 18,
  height: 18,
  borderRadius: "50%",
  background: NAVY,
  color: "#fff",
  fontSize: 11,
  fontWeight: 700,
  flexShrink: 0,
};
const lancSub: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: "#374151",
  display: "block",
  marginBottom: 4,
};
// Campos do painel de filtros da aba Lançamentos.
const filtroInp: React.CSSProperties = {
  width: "100%",
  border: "1.5px solid #e5e7eb",
  borderRadius: 8,
  padding: "8px 10px",
  fontSize: 13,
  color: NAVY,
  outline: "none",
  boxSizing: "border-box",
  background: "#fff",
  fontFamily: "inherit",
};
const filtroLbl: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 600,
  color: "#6b7280",
  marginBottom: 5,
};
const emptyForm = {
  nome: "",
  codigo: "",
  area: "",
  localizacao: "",
  mudasPlantadas: "",
  cultura: "",
  produtorId: "",
  status: "ATIVA",
  dataPlantio: "",
  dataColheita: "",
  observacao: "",
};
const emptyRegistro = {
  data: hojeISO(),
  tipo: "PLANTIO",
  descricao: "",
  custo: "",
};
const emptyProdutorForm = {
  codigo: "",
  nome: "",
  tipo: "FISICA",
  cpf: "",
  cnpj: "",
  inscricaoEstadual: "",
  telefone: "",
  endereco: "",
};
const emptyMeeiroForm = {
  codigo: "",
  produtorId: "",
  nome: "",
  nomeFantasia: "",
  cpf: "",
  chavePix: "",
  percentual: "40",
  valorEmba: "0",
  endereco: "",
  telefone: "",
};
const emptyProdutoForm = {
  nome: "",
  sku: "",
  unidade: "CAIXA",
  preco: "",
  estoqueMinimo: "",
  ondeCadastrar: "catalogo",
  produtorId: "",
};
const emptyLancForm = {
  produtorId: "",
  data: hojeISO(),
  rocaId: "",
  meeiroIds: [] as string[],
  produtoId: "",
  quantidade: "",
  preco: "",
  nrDoc: "",
  combustivel: "0",
  bandejaEmbalagem: "0",
  valesDinheiro: "0",
  creditos: "0",
  debitosAnteriores: "0",
};
const emptyFechForm = {
  produtorId: "",
  dataInicio: hojeISO(),
  dataFim: hojeISO(),
  dataPagamento: hojeISO(),
  combustivel: "0",
  bandejaEmbalagem: "0",
  valesDinheiro: "0",
  creditos: "0",
  debitosAnteriores: "0",
};

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        style={{
          display: "block",
          fontSize: 12,
          fontWeight: 600,
          color: "#374151",
          marginBottom: 6,
        }}
      >
        {label}
      </label>
      {children}
    </div>
  );
}

type ChartRow = Record<string, string | number>;

function BarChart({
  data,
  keys,
  colors,
}: {
  data: ChartRow[];
  keys: string[];
  colors: string[];
}) {
  if (data.length === 0 || keys.length === 0) {
    return (
      <div
        style={{
          height: 260,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#9ca3af",
          fontSize: 13,
        }}
      >
        Sem dados para exibir
      </div>
    );
  }
  const W = 760,
    H = 260,
    ml = 52,
    mr = 20,
    mt = 12,
    mb = 40;
  const cW = W - ml - mr,
    cH = H - mt - mb;
  const maxVal = Math.max(
    ...data.flatMap((d) => keys.map((k) => Number(d[k]) || 0)),
    1,
  );
  const rMax = Math.ceil(maxVal / 5) * 5 || 10;
  const gW = cW / data.length;
  const bW = Math.min((gW * 0.75) / Math.max(keys.length, 1), 30);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: 260 }}>
      {Array.from({ length: 6 }, (_, i) => {
        const val = (rMax / 5) * (5 - i);
        const y = mt + (cH / 5) * i;
        return (
          <g key={i}>
            <line
              x1={ml}
              y1={y}
              x2={W - mr}
              y2={y}
              stroke="#f0f0f0"
              strokeWidth={1}
            />
            <text
              x={ml - 6}
              y={y + 4}
              textAnchor="end"
              fontSize={10}
              fill="#9ca3af"
            >
              {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val.toFixed(0)}
            </text>
          </g>
        );
      })}
      {data.map((d, gi) => {
        const totalBarW = keys.length * (bW + 2) - 2;
        const gx = ml + gi * gW + gW / 2 - totalBarW / 2;
        return (
          <g key={gi}>
            {keys.map((k, ki) => {
              const val = Number(d[k]) || 0;
              const bh = (val / rMax) * cH;
              const x = gx + ki * (bW + 2);
              const y = mt + cH - bh;
              if (bh < 1) return null;
              return (
                <g key={ki}>
                  <rect
                    x={x}
                    y={y}
                    width={bW}
                    height={bh}
                    fill={colors[ki % colors.length]}
                    rx={3}
                  />
                  {bh > 16 && (
                    <text
                      x={x + bW / 2}
                      y={y + bh - 5}
                      textAnchor="middle"
                      fontSize={9}
                      fill="#fff"
                      fontWeight="700"
                    >
                      {val.toFixed(0)}
                    </text>
                  )}
                </g>
              );
            })}
            <text
              x={ml + gi * gW + gW / 2}
              y={mt + cH + 20}
              textAnchor="middle"
              fontSize={10}
              fill="#6b7280"
            >
              {d.label}
            </text>
          </g>
        );
      })}
      <line
        x1={ml}
        y1={mt + cH}
        x2={W - mr}
        y2={mt + cH}
        stroke="#e5e7eb"
        strokeWidth={1.5}
      />
      <line
        x1={ml}
        y1={mt}
        x2={ml}
        y2={mt + cH}
        stroke="#e5e7eb"
        strokeWidth={1.5}
      />
    </svg>
  );
}

type PagamentoMeeiroRecord = {
  id: string;
  parceiroId: string;
  valor: number;
  formaPag: string;
  conta: string | null;
  dataPag: string;
  observacao: string | null;
  status: string;
  fechamentoMeeiroId: string | null;
  createdAt: string;
};

type FechamentoRecord = {
  id: string;
  produtorId: string;
  produtorNome: string;
  dataInicio: string;
  dataFim: string;
  dataPagamento: string;
  valorBruto?: number | null;
  valorPago?: number | null;
  combustivel: number;
  bandejaEmbalagem: number;
  valesDinheiro: number;
  creditos: number;
  debitosAnteriores: number;
  status: string;
  createdAt: string;
};

type ColheitaEditRow = {
  id: string;
  data: string;
  produtoId: string;
  produtoNome: string;
  quantidadeTotal: number;
  descarte: number;
  preco: number;
  precoProdutor: number | null;
  precoMeeiro: number | null;
  parceiroId: string | null;
  percParceiro: number;
};
type ColheitaEditApi = Omit<ColheitaEditRow, "produtoNome"> & { produto?: { nome: string } | null };
const paraEditar = (c: ColheitaEditApi): ColheitaEditRow => ({
  id: c.id,
  data: c.data.slice(0, 10),
  produtoId: c.produtoId,
  produtoNome: c.produto?.nome ?? "",
  quantidadeTotal: c.quantidadeTotal,
  descarte: c.descarte ?? 0,
  preco: Number(c.preco),
  precoProdutor: c.precoProdutor == null ? null : Number(c.precoProdutor),
  precoMeeiro: c.precoMeeiro == null ? null : Number(c.precoMeeiro),
  parceiroId: c.parceiroId,
  percParceiro: c.percParceiro,
});
/** Bruto do meeiro: caixas dele × o preço que vale para ele. */
const brutoDoMeeiro = (
  cs: { quantidadeTotal: number; descarte: number; percParceiro: number; preco: number; precoMeeiro?: number | null }[],
) =>
  cs.reduce(
    (s, c) => s + arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * precoDoMeeiro(c),
    0,
  );

type LancamentoCustoRecord = {
  id: string;
  produtorId: string | null;
  rocaId: string | null;
  data: string;
  combustivel: number;
  bandejaEmbalagem: number;
  valesDinheiro: number;
  creditos: number;
  debitosAnteriores: number;
  observacao: string | null;
  createdAt: string;
};

type ValeRecord = {
  id: string;
  produtorId: string | null;
  parceiroId: string | null;
  valor: number;
  data: string;
  observacao: string | null;
  status: string;
  fechamentoId: string | null;
  fechamentoMeeiroId: string | null;
  createdAt: string;
};

type FechamentoMeeiroRecord = {
  id: string;
  parceiroId: string;
  dataInicio: string;
  dataFim: string;
  dataPagamento: string;
  valorBruto: number;
  combustivel: number;
  bandejaEmbalagem: number;
  valesDinheiro: number;
  creditos: number;
  debitosAnteriores: number;
  valesDeduzidos: number;
  valorPago: number;
  status: string;
  observacao: string | null;
  createdAt: string;
};

export default function RocasClient({
  rocas: initialRocas,
  produtores,
  colheitas: initialColheitas,
  parceiros,
  produtos,
  pagamentosMeeiro: initialPagamentos,
  fechamentos: initialFechamentos,
  custos: initialCustos,
  vales: initialVales,
  fechamentosMeeiro: initialFechamentosMeeiro,
  abasPermitidas,
  usuarioId,
  usuarioNome,
}: {
  abasPermitidas?: string[];
  usuarioId?: string;
  usuarioNome?: string | null;
  rocas: Roca[];
  produtores: Produtor[];
  colheitas: Colheita[];
  parceiros: ParceiroProp[];
  produtos: Produto[];
  pagamentosMeeiro: PagamentoMeeiroRecord[];
  fechamentos: FechamentoRecord[];
  custos: LancamentoCustoRecord[];
  vales: ValeRecord[];
  fechamentosMeeiro: FechamentoMeeiroRecord[];
}) {
  const toast = useToast();
  const router = useRouter();

  const [rocas, setRocas] = useState<Roca[]>(initialRocas);
  const [colheitas, setColheitas] = useState<Colheita[]>(initialColheitas);
  const [produtoresState, setProdutoresState] =
    useState<Produtor[]>(produtores);
  const [pagamentosState, setPagamentosState] =
    useState<PagamentoMeeiroRecord[]>(initialPagamentos);
  const [parceirosState, setParceirosState] =
    useState<ParceiroProp[]>(parceiros);
  const [produtosState, setProdutosState] = useState<Produto[]>(produtos);
  const [custosState, setCustosState] =
    useState<LancamentoCustoRecord[]>(initialCustos);
  const [valesState, setValesState] = useState<ValeRecord[]>(initialVales);
  const [fechamentosMeeiroState, setFechamentosMeeiroState] = useState<
    FechamentoMeeiroRecord[]
  >(initialFechamentosMeeiro);
  // Abas liberadas para o usuário logado (permissões em lib/permissoes.ts).
  // Os atalhos internos que trocam de aba também passam por aqui, então um
  // atendente nunca cai numa aba que não pode ver.
  const tabsVisiveis = abasPermitidas
    ? TABS.filter((t) => abasPermitidas.includes(t.id))
    : TABS;
  const [showRelLanc, setShowRelLanc] = useState(false);
  // Aba do modo celular (Início · Lançamentos · Relatórios · Conta).
  const [abaApp, setAbaApp] = useState<AbaApp>("inicio");
  const [activeTab, setActiveTabRaw] = useState(
    tabsVisiveis[0]?.id ?? "dashboard",
  );
  const setActiveTab = (id: string) => {
    if (tabsVisiveis.some((t) => t.id === id)) setActiveTabRaw(id);
  };
  const [filterRoca, setFilterRoca] = useState("todas");

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Roca | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [selected, setSelected] = useState<Roca | null>(null);
  const [regForm, setRegForm] = useState(emptyRegistro);
  const [savingReg, setSavingReg] = useState(false);
  const [regError, setRegError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Roca | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [searchProdutor, setSearchProdutor] = useState("");
  const [showProdutorModal, setShowProdutorModal] = useState(false);
  const [editingProdutor, setEditingProdutor] = useState<Produtor | null>(null);
  const [produtorForm, setProdutorForm] = useState(emptyProdutorForm);
  const [savingProdutor, setSavingProdutor] = useState(false);
  const [produtorFormError, setProdutorFormError] = useState("");
  const [deleteProdutorTarget, setDeleteProdutorTarget] =
    useState<Produtor | null>(null);
  const [deletingProdutor, setDeletingProdutor] = useState(false);

  const [searchMeeiro, setSearchMeeiro] = useState("");
  const [showMeeiroModal, setShowMeeiroModal] = useState(false);
  const [editingMeeiro, setEditingMeeiro] = useState<ParceiroProp | null>(null);
  const [meeiroForm, setMeeiroForm] = useState(emptyMeeiroForm);
  const [savingMeeiro, setSavingMeeiro] = useState(false);
  const [meeiroFormError, setMeeiroFormError] = useState("");
  const [deleteMeeiroTarget, setDeleteMeeiroTarget] =
    useState<ParceiroProp | null>(null);
  type MovimentoMeeiro = {
    colheitas: number;
    pagamentos: number;
    vales: number;
    fechamentos: number;
    total: number;
  };
  const [deleteMeeiroMovimento, setDeleteMeeiroMovimento] =
    useState<MovimentoMeeiro | null>(null);
  const [deleteMeeiroCiente, setDeleteMeeiroCiente] = useState(false);
  const [deletingMeeiro, setDeletingMeeiro] = useState(false);
  const [deleteMeeiroError, setDeleteMeeiroError] = useState("");

  const [searchProduto, setSearchProduto] = useState("");
  const [showProdutoModal, setShowProdutoModal] = useState(false);
  const [editingProduto, setEditingProduto] = useState<Produto | null>(null);
  const [produtoForm, setProdutoForm] = useState(emptyProdutoForm);
  const [savingProduto, setSavingProduto] = useState(false);
  const [produtoFormError, setProdutoFormError] = useState("");
  const [deleteProdutoTarget, setDeleteProdutoTarget] =
    useState<Produto | null>(null);

  const [searchLanc, setSearchLanc] = useState("");
  // Painel de filtros da aba Lançamentos (data / produtor / meeiro / produto).
  const [showLancFiltros, setShowLancFiltros] = useState(false);
  const [lancFiltroDe, setLancFiltroDe] = useState("");
  const [lancFiltroAte, setLancFiltroAte] = useState("");
  const [lancFiltroProdutor, setLancFiltroProdutor] = useState("");
  const [lancFiltroMeeiro, setLancFiltroMeeiro] = useState("");
  const [lancFiltroProduto, setLancFiltroProduto] = useState("");
  const [lancOrdemAsc, setLancOrdemAsc] = useState(false);
  const [showLancModal, setShowLancModal] = useState(false);
  const [lancForm, setLancForm] = useState(emptyLancForm);
  const [embalagemPadrao, setEmbalagemPadrao] = useState("1.40");

  useEffect(() => {
    fetch("/api/configuracoes?chave=valorEmbalagemPadrao")
      .then((r) => r.json())
      .then((d) => {
        if (d?.valor != null) setEmbalagemPadrao((parseFloat(d.valor) || 0).toFixed(2));
      })
      .catch(() => {});
  }, []);

  /**
   * Põe o estoque em dia sozinho, sem depender do botão: lançamento feito antes
   * de a colheita passar a alimentar o estoque entra aqui. O endpoint só cria o
   * que falta, então rodar de novo não duplica — e quando não há pendência ele
   * não escreve nada. Roda uma vez por visita à tela, em silêncio.
   */
  useEffect(() => {
    fetch("/api/estoque/sync-lancamentos", { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.sincronizados > 0) router.refresh();
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [savingLanc, setSavingLanc] = useState(false);
  const [lancError, setLancError] = useState("");
  type LancItem = {
    produtoId: string;
    produtoNome: string;
    quantidade: number;
    preco: number;
    bandeja: number;
    nrDoc: string;
  };
  const [lancItems, setLancItems] = useState<LancItem[]>([]);
  const [lancMenuId, setLancMenuId] = useState<string | null>(null);
  const [lancPage, setLancPage] = useState(1);
  const [lancMenuPos, setLancMenuPos] = useState({ top: 0, right: 0 });
  const [lancViewId, setLancViewId] = useState<string | null>(null);
  const [lancEditId, setLancEditId] = useState<string | null>(null);
  const [lancEditForm, setLancEditForm] = useState({
    data: "",
    produtorId: "",
    rocaId: "",
    parceiroId: "",
    percParceiro: "",
    produtoId: "",
    quantidade: "",
    preco: "",
    bandeja: "",
    nrDoc: "",
    combustivel: "",
    observacao: "",
  });
  const [savingLancEdit, setSavingLancEdit] = useState(false);

  const [pagamentoStatus, setPagamentoStatus] = useState<"aberto" | "quitado">(
    "aberto",
  );
  const [searchPagamento, setSearchPagamento] = useState("");
  const [pagamentoFiltroProdutor, setPagamentoFiltroProdutor] = useState("");
  const [showHistoricoPag, setShowHistoricoPag] = useState(false);
  const [histBuscaNome, setHistBuscaNome] = useState("");
  const [histDataInicio, setHistDataInicio] = useState("");
  const [histDataFim, setHistDataFim] = useState("");

  const [notasProdId, setNotasProdId] = useState("");
  const [notasRocaId, setNotasRocaId] = useState("");
  const [notasProdutoId, setNotasProdutoId] = useState("");
  const [notasDateI, setNotasDateI] = useState("");
  const [notasDateF, setNotasDateF] = useState("");
  const [meeiroRelId, setMeeiroRelId] = useState("");
  const [meeiroRelDateI, setMeeiroRelDateI] = useState("");
  const [meeiroRelDateF, setMeeiroRelDateF] = useState("");
  const [repParcId, setRepParcId] = useState("");
  const [repDateI, setRepDateI] = useState("");
  const [repDateF, setRepDateF] = useState("");
  const [repRocaId, setRepRocaId] = useState("");
  const [empDateI, setEmpDateI] = useState("");
  const [empDateF, setEmpDateF] = useState("");
  const [empRocaId, setEmpRocaId] = useState("");

  type PagItem = {
    id: string;
    nome: string;
    chavePix: string | null;
    valorReceber: number;
    emprestimo: number;
    descEmprestimo: number;
    valorFinal: number;
    produtorId: string;
    produtorNome: string;
    emAberto?: boolean;
    valorAberto?: number;
    valorPendentes?: number;
    adiantado?: number;
    pendentesIds?: string[];
  };
  const [pagarMenuId, setPagarMenuId] = useState<string | null>(null);
  const [pagarModal, setPagarModal] = useState<PagItem | null>(null);
  const [pagarFormaPag, setPagarFormaPag] = useState("PIX");
  const [pagarConta, setPagarConta] = useState("");
  const [pagarData, setPagarData] = useState(
    hojeISO(),
  );
  const [pagarObs, setPagarObs] = useState("");
  const [pagarMenuPos, setPagarMenuPos] = useState({ top: 0, right: 0 });

  const [fecharMeeiroModal, setFecharMeeiroModal] = useState<PagItem | null>(
    null,
  );
  const [fecharValesSelecionados, setFecharValesSelecionados] = useState<
    string[]
  >([]);
  // Pagamentos avulsos que o usuário escolheu absorver neste fechamento
  const [fecharPagosSelecionados, setFecharPagosSelecionados] = useState<
    string[]
  >([]);
  const [fecharDataInicio, setFecharDataInicio] = useState("");
  const [fecharDataFim, setFecharDataFim] = useState(
    hojeISO(),
  );
  const [fecharDataPagamento, setFecharDataPagamento] = useState(
    hojeISO(),
  );
  const [savingFecharMeeiro, setSavingFecharMeeiro] = useState(false);
  const [fecharMeeiroError, setFecharMeeiroError] = useState("");
  const [fecharBruto, setFecharBruto] = useState(0);
  const [fecharAjustar, setFecharAjustar] = useState(false);
  const [fecharDatasAdicionais, setFecharDatasAdicionais] = useState<string[]>([]);
  const [fecharCalNav, setFecharCalNav] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() });
  const [fecharDedForm, setFecharDedForm] = useState({
    combustivel: "0",
    bandejaEmbalagem: "0",
    valesDinheiro: "0",
    creditos: "0",
    debitosAnteriores: "0",
  });

  // ── Aba "Pagamento Meeiros": visão por fechamento (igual à do produtor) ──
  // Cada pagamento fica ligado a um fechamento (período, valor, status), e o
  // adiantamento é um lançamento próprio, abatido no fechamento seguinte.
  const [meeiroView, setMeeiroView] = useState<"fechamentos" | "saldo">("fechamentos");
  const [fechMeeiroFiltro, setFechMeeiroFiltro] = useState("");
  const [fechMeeiroStatus, setFechMeeiroStatus] = useState<"TODOS" | "PENDENTE" | "PAGO">("TODOS");
  const [buscaFechMeeiro, setBuscaFechMeeiro] = useState("");
  const [adiantModal, setAdiantModal] = useState<null | {
    parceiroId: string;
    valor: string;
    data: string;
    formaPag: string;
    obs: string;
  }>(null);
  const [salvandoAdiant, setSalvandoAdiant] = useState(false);
  // Menu "⋯" de cada fechamento de meeiro (mesmo padrão da aba do produtor).
  const [fechMeeiroMenu, setFechMeeiroMenu] = useState<null | { id: string; top: number; right: number }>(null);

  async function editarFechamentoMeeiro(f: FechamentoMeeiroRecord) {
    setEditFechMeeiroError("");
    setEditFechMeeiroForm({
      dataInicio: f.dataInicio.slice(0, 10),
      dataFim: f.dataFim.slice(0, 10),
      dataPagamento: f.dataPagamento.slice(0, 10),
      valorBruto: String(f.valorBruto),
      valorPago: String(f.valorPago),
      combustivel: String(f.combustivel),
      bandejaEmbalagem: String(f.bandejaEmbalagem),
      valesDinheiro: String(f.valesDinheiro),
      creditos: String(f.creditos),
      debitosAnteriores: String(f.debitosAnteriores),
      valesDeduzidos: String(f.valesDeduzidos),
    });
    setEditFechMeeiroColheitas([]);
    setEditFechMeeiroPrecos({});
    setEditFechMeeiroValesAbertos(0);
    setEditFechMeeiroTarget(f);
    try {
      const res = await fetch(`/api/fechamento-meeiro/${f.id}`);
      if (res.ok) {
        const data = await res.json();
        setEditFechMeeiroColheitas((data.colheitas ?? []).map(paraEditar));
        const valesAbertos = (data.vales ?? [])
          .filter((v: { status: string }) => v.status === "ABERTO")
          .reduce((s: number, v: { valor: number }) => s + Number(v.valor), 0);
        setEditFechMeeiroValesAbertos(valesAbertos);
      }
    } catch {
      /* a edição abre mesmo sem a lista de colheitas */
    }
  }

  async function statusFechamentoMeeiro(f: FechamentoMeeiroRecord, status: "PAGO" | "PENDENTE") {
    const nome = parceirosState.find((p) => p.id === f.parceiroId)?.nome ?? "meeiro";
    const msg =
      status === "PAGO"
        ? `Marcar como PAGO o fechamento de ${nome} (${fmtDate(f.dataInicio)} a ${fmtDate(f.dataFim)}) — ${fmtCurrency(f.valorPago)}?`
        : `Voltar para PENDENTE o fechamento de ${nome} (${fmtDate(f.dataInicio)} a ${fmtDate(f.dataFim)})?`;
    if (!window.confirm(msg)) return;
    try {
      const res = await fetch(`/api/fechamento-meeiro/${f.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
      setFechamentosMeeiroState((prev) =>
        prev.map((x) => (x.id === f.id ? { ...x, status } : x)),
      );
      toast.success(status === "PAGO" ? "Marcado como pago" : "Voltou para pendente", nome);
    } catch {
      toast.error("Erro ao atualizar");
    }
  }

  async function excluirFechamentoMeeiro(f: FechamentoMeeiroRecord) {
    const nome = parceirosState.find((p) => p.id === f.parceiroId)?.nome ?? "meeiro";
    if (
      !window.confirm(
        `Excluir o fechamento de ${nome} (${fmtDate(f.dataInicio)} a ${fmtDate(f.dataFim)})? Os vales e adiantamentos abatidos nele voltam a ficar em aberto.`,
      )
    )
      return;
    try {
      const res = await fetch(`/api/fechamento-meeiro/${f.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setFechamentosMeeiroState((prev) => prev.filter((x) => x.id !== f.id));
      router.refresh();
      setValesState((prev) =>
        prev.map((v) =>
          v.fechamentoMeeiroId === f.id ? { ...v, status: "ABERTO", fechamentoMeeiroId: null } : v,
        ),
      );
      setPagamentosState((prev) =>
        prev.map((p) =>
          p.fechamentoMeeiroId === f.id ? { ...p, status: "CONFIRMADO", fechamentoMeeiroId: null } : p,
        ),
      );
      toast.success("Fechamento excluído", nome);
    } catch {
      toast.error("Erro ao excluir");
    }
  }

  async function salvarAdiantamento() {
    if (!adiantModal) return;
    const valor = parseFloat(adiantModal.valor.replace(",", "."));
    if (!adiantModal.parceiroId || !(valor > 0) || !adiantModal.data) {
      toast.error("Preencha meeiro, valor e data");
      return;
    }
    setSalvandoAdiant(true);
    try {
      const res = await fetch("/api/pagamento-meeiro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parceiroId: adiantModal.parceiroId,
          valor: Math.round(valor * 100) / 100,
          formaPag: adiantModal.formaPag,
          dataPag: adiantModal.data,
          observacao: adiantModal.obs ? `Adiantamento — ${adiantModal.obs}` : "Adiantamento",
        }),
      });
      if (!res.ok) throw new Error();
      const novo: PagamentoMeeiroRecord = await res.json();
      setPagamentosState((prev) => [novo, ...prev]);
      const nome = parceirosState.find((p) => p.id === adiantModal.parceiroId)?.nome ?? "";
      toast.success("Adiantamento registrado", `${nome}: ${fmtCurrency(valor)} — será abatido no próximo fechamento`);
      setAdiantModal(null);
    } catch {
      toast.error("Erro ao registrar adiantamento");
    } finally {
      setSalvandoAdiant(false);
    }
  }

  async function excluirAdiantamento(p: PagamentoMeeiroRecord) {
    const nome = parceirosState.find((x) => x.id === p.parceiroId)?.nome ?? "meeiro";
    if (!window.confirm(`Excluir o adiantamento de ${fmtCurrency(p.valor)} de ${nome} (${fmtDate(p.dataPag)})?`)) return;
    try {
      const res = await fetch("/api/pagamento-meeiro", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id }),
      });
      if (!res.ok) throw new Error();
      setPagamentosState((prev) => prev.filter((x) => x.id !== p.id));
      toast.success("Adiantamento excluído", nome);
    } catch {
      toast.error("Erro ao excluir");
    }
  }

  function openFecharMeeiro(item: PagItem) {
    setFecharMeeiroError("");
    setConfirmDeleteFechMeeiroId(null);
    // Mesmo padrão do produtor: vale em aberto já entra marcado para abater.
    setFecharValesSelecionados(
      valesState
        .filter((v) => v.parceiroId === item.id && v.status === "ABERTO")
        .map((v) => v.id),
    );
    setFecharAjustar(false);
    setFecharDedForm({
      combustivel: "0",
      bandejaEmbalagem: "0",
      valesDinheiro: "0",
      creditos: "0",
      debitosAnteriores: "0",
    });
    setFecharBruto(item.valorReceber);
    const fechsDoParceiro = fechamentosMeeiroState
      .filter((f) => f.parceiroId === item.id)
      .sort((a, b) => (a.dataFim < b.dataFim ? 1 : -1));
    const csParceiro = colheitas
      .filter((c) => c.parceiroId === item.id)
      .sort((a, b) => (a.data < b.data ? -1 : 1));
    const inicio = fechsDoParceiro[0]
      ? (() => {
          const d = new Date(fechsDoParceiro[0].dataFim)
          d.setUTCDate(d.getUTCDate() + 1)
          return d.toISOString().slice(0, 10)
        })()
      : (csParceiro[0]?.data.slice(0, 10) ??
        hojeISO());
    // Mesmo critério do produtor: dias com colheita ainda não paga entram no
    // período e já vêm marcados no calendário.
    const fechadosMeeiro = fechsDoParceiro.map((f) => ({
      ini: f.dataInicio.slice(0, 10),
      fim: f.dataFim.slice(0, 10),
    }));
    const abertosMeeiro = [
      ...new Set(
        csParceiro
          .map((c) => c.data.slice(0, 10))
          .filter((ds) => !fechamentoDoDia(fechadosMeeiro, ds)),
      ),
    ].sort();
    let inicioPeriodo = inicio;
    for (const d of abertosMeeiro) {
      if (d >= inicioPeriodo) break;
      if (!fechadosMeeiro.some((p) => p.ini <= inicioPeriodo && p.fim >= d)) {
        inicioPeriodo = d;
        break;
      }
    }
    const todayStr = hojeISO();
    let fimPeriodo = todayStr > inicioPeriodo ? todayStr : inicioPeriodo;
    const ultimoAbertoMeeiro = abertosMeeiro[abertosMeeiro.length - 1] ?? "";
    if (ultimoAbertoMeeiro > fimPeriodo) fimPeriodo = ultimoAbertoMeeiro;
    setFecharDataInicio(inicioPeriodo);
    setFecharDataFim(fimPeriodo);
    setFecharDataPagamento(todayStr);
    const marcados = abertosMeeiro.filter((d) => d >= inicioPeriodo && d <= fimPeriodo);
    setFecharDatasAdicionais(marcados.length > 0 ? marcados : [todayStr]);
    setFecharCalNav({ year: new Date().getFullYear(), month: new Date().getMonth() });
    setFecharPrecos({});
    setFecharMeeiroModal(item);
  }

  const [fechamentosState, setFechamentosState] = useState<FechamentoRecord[]>(
    initialFechamentos ?? [],
  );
  const [showFechModal, setShowFechModal] = useState(false);
  const [relatorioPreview, setRelatorioPreview] =
    useState<RelatorioPreviewData | null>(null);
  const [fechForm, setFechForm] = useState(emptyFechForm);
  const [savingFech, setSavingFech] = useState(false);
  const [fechError, setFechError] = useState("");
  // Preço da caixa acertado em cada fechamento — só o que foi mexido na tela.
  const [fechPrecos, setFechPrecos] = useState<PrecosEditados>({});
  const [fecharPrecos, setFecharPrecos] = useState<PrecosEditados>({});
  const [editFechPrecos, setEditFechPrecos] = useState<PrecosEditados>({});
  const [editFechMeeiroPrecos, setEditFechMeeiroPrecos] = useState<PrecosEditados>({});
  const [deleteFechTarget, setDeleteFechTarget] =
    useState<FechamentoRecord | null>(null);
  const [deletingFech, setDeletingFech] = useState(false);
  const [fechAjustar, setFechAjustar] = useState(false);
  const [fechDebitarBandeja, setFechDebitarBandeja] = useState(true);
  const [fechDatasAdicionais, setFechDatasAdicionais] = useState<string[]>([hojeISO()]);
  const [fechCalNav, setFechCalNav] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() });
  const [fechValesSelecionados, setFechValesSelecionados] = useState<
    string[]
  >([]);
  const [fechProdutorFilter, setFechProdutorFilter] = useState("");
  const [fechStatusFilter, setFechStatusFilter] = useState<
    "TODOS" | "PENDENTE" | "PAGO"
  >("TODOS");
  const [searchFech, setSearchFech] = useState("");

  /* Relatório de fechamentos: escolhe a pessoa e o período aqui; quais
     fechamentos entram no PDF é decidido na tela de seleção seguinte.
     O tipo diz de qual aba o modal foi aberto — meeiro busca em
     parceirosState, produtor em produtoresState. */
  const [relFechTipo, setRelFechTipo] = useState<"meeiro" | "produtor" | null>(null);
  const [relFechBusca, setRelFechBusca] = useState("");
  const [relFechId, setRelFechId] = useState("");
  const [relFechInicio, setRelFechInicio] = useState("");
  const [relFechFim, setRelFechFim] = useState("");

  function abrirRelatorioFechamentos(tipo: "meeiro" | "produtor") {
    setRelFechBusca("");
    setRelFechId("");
    setRelFechInicio("");
    setRelFechFim("");
    setRelFechTipo(tipo);
  }

  const [fechMenuId, setFechMenuId] = useState<string | null>(null);
  const [fechMenuPos, setFechMenuPos] = useState({ top: 0, right: 0 });
  const [editFechTarget, setEditFechTarget] = useState<FechamentoRecord | null>(null);
  const [editFechForm, setEditFechForm] = useState({ dataInicio: '', dataFim: '', dataPagamento: '', valorBruto: '', valorPago: '', combustivel: '0', bandejaEmbalagem: '0', valesDinheiro: '0', creditos: '0', debitosAnteriores: '0' });
  const [editFechColheitas, setEditFechColheitas] = useState<ColheitaEditRow[]>([]);
  const [editFechValesAbertos, setEditFechValesAbertos] = useState(0);
  const [savingEditFech, setSavingEditFech] = useState(false);
  const [editFechError, setEditFechError] = useState('');

  const [confirmDeleteFechMeeiroId, setConfirmDeleteFechMeeiroId] = useState<string | null>(null);
  const [deletingFechMeeiroId, setDeletingFechMeeiroId] = useState<string | null>(null);
  const [editFechMeeiroTarget, setEditFechMeeiroTarget] = useState<FechamentoMeeiroRecord | null>(null);
  const [editFechMeeiroForm, setEditFechMeeiroForm] = useState({ dataInicio: '', dataFim: '', dataPagamento: '', valorBruto: '0', valorPago: '0', combustivel: '0', bandejaEmbalagem: '0', valesDinheiro: '0', creditos: '0', debitosAnteriores: '0', valesDeduzidos: '0' });
  const [editFechMeeiroColheitas, setEditFechMeeiroColheitas] = useState<ColheitaEditRow[]>([]);
  const [editFechMeeiroValesAbertos, setEditFechMeeiroValesAbertos] = useState(0);
  const [savingEditFechMeeiro, setSavingEditFechMeeiro] = useState(false);
  const [editFechMeeiroError, setEditFechMeeiroError] = useState('');

  // Auto-refresh: só quando o usuário volta para esta aba do navegador
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  // Sincroniza os estados principais quando o servidor retorna dados novos
  useEffect(() => {
    setColheitas(initialColheitas);
  }, [initialColheitas]);
  useEffect(() => {
    setCustosState(initialCustos);
  }, [initialCustos]);
  useEffect(() => {
    setFechamentosState(initialFechamentos ?? []);
  }, [initialFechamentos]);
  useEffect(() => {
    // O preço acertado no fechamento do produtor corrige o do meeiro pendente.
    setFechamentosMeeiroState(initialFechamentosMeeiro);
  }, [initialFechamentosMeeiro]);

  // Recalcula o bruto e a embalagem do meeiro quando o período muda no modal de fechamento
  useEffect(() => {
    if (!fecharMeeiroModal || !fecharDataInicio || !fecharDataFim) return
    const csRange = colheitas.filter(c =>
      c.parceiroId === fecharMeeiroModal.id &&
      c.data.slice(0, 10) >= fecharDataInicio &&
      c.data.slice(0, 10) <= fecharDataFim
    )
    setFecharBruto(brutoDoMeeiro(csRange))
    // Embalagem devida pelo meeiro no período: caixas do meeiro × bandeja de cada
    // colheita (mesma regra da lista "Valor a receber" e do recibo avulso). O campo
    // do formulário guarda o custo TOTAL do período e o envio desconta só a fatia
    // do meeiro (× perc%), então converte de volta dividindo pelo percentual.
    const embMeeiro = csRange.reduce((s, c) => s + arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * (c.bandeja || 0), 0)
    const perc = parceirosState.find(p => p.id === fecharMeeiroModal.id)?.percentual ?? 0
    const embTotal = perc > 0 ? Math.round((embMeeiro / (perc / 100)) * 100) / 100 : 0
    setFecharDedForm(f => ({ ...f, bandejaEmbalagem: String(embTotal) }))
    // Pré-marca os adiantamentos (pagamentos avulsos ainda não abatidos) feitos
    // a partir do início do período — inclusive depois do fim, porque o meeiro
    // costuma receber dias depois da semana colhida. São exatamente os que o
    // "Valor a receber" já desconta; deixar de abater pagaria duas vezes.
    setFecharPagosSelecionados(
      pagamentosState
        .filter(p =>
          p.parceiroId === fecharMeeiroModal.id &&
          p.status === 'CONFIRMADO' &&
          !p.fechamentoMeeiroId &&
          p.dataPag.slice(0, 10) >= fecharDataInicio
        )
        .map(p => p.id),
    )
  }, [fecharMeeiroModal, fecharDataInicio, fecharDataFim, colheitas, parceirosState, pagamentosState])

  // Ao selecionar produtor: auto-preenche datas (a partir do último fechamento) e custos dos lançamentos
  useEffect(() => {
    setFechPrecos({});
    if (!showFechModal || !fechForm.produtorId) return;
    const today = hojeISO();
    const prodFechs = fechamentosState
      .filter((f) => f.produtorId === fechForm.produtorId)
      .sort(
        (a, b) => new Date(b.dataFim).getTime() - new Date(a.dataFim).getTime(),
      );
    let dataInicio: string;
    if (prodFechs.length > 0) {
      const lastFim = new Date(prodFechs[0].dataFim);
      lastFim.setUTCDate(lastFim.getUTCDate() + 1);
      dataInicio = lastFim.toISOString().slice(0, 10);
    } else {
      const prodCustos = custosState.filter(
        (c) => c.produtorId === fechForm.produtorId,
      );
      if (prodCustos.length > 0) {
        dataInicio = [...prodCustos]
          .sort((a, b) => a.data.localeCompare(b.data))[0]
          .data.slice(0, 10);
      } else {
        dataInicio = new Date(
          new Date().getFullYear(),
          new Date().getMonth(),
          1,
        )
          .toISOString()
          .slice(0, 10);
      }
    }
    // Lançamentos em aberto (colheita que não caiu em nenhum fechamento) entram
    // no período por padrão. Antes o modal partia do dia 1º do mês (ou de hoje,
    // ao reabrir para o mesmo produtor) e colheita de dias anteriores ficava de
    // fora sem aviso. Só estica o início até um dia em aberto se não houver
    // fechamento no meio — senão pagaria de novo colheita já acertada.
    const fechadosProd = prodFechs.map((f) => ({
      ini: f.dataInicio.slice(0, 10),
      fim: f.dataFim.slice(0, 10),
    }));
    const abertosProd = [
      ...new Set(
        colheitas
          .filter((c) => c.produtorId === fechForm.produtorId)
          .map((c) => c.data.slice(0, 10))
          .filter((ds) => !fechamentoDoDia(fechadosProd, ds)),
      ),
    ].sort();
    for (const d of abertosProd) {
      if (d >= dataInicio) break;
      if (!fechadosProd.some((p) => p.ini <= dataInicio && p.fim >= d)) {
        dataInicio = d;
        break;
      }
    }
    const ultimoAberto = abertosProd[abertosProd.length - 1] ?? "";
    // Se o último fechamento já cobre até hoje, o início calculado (hoje+1) ficaria depois do fim — usa o início como fim também
    let dataFim = dataInicio > today ? dataInicio : today;
    if (ultimoAberto > dataFim) dataFim = ultimoAberto;
    setFechDatasAdicionais(
      abertosProd.filter((d) => d >= dataInicio && d <= dataFim),
    );
    const inicio = new Date(dataInicio);
    const fim = new Date(dataFim + "T23:59:59");
    const relevantes = custosState.filter(
      (c) =>
        c.produtorId === fechForm.produtorId &&
        new Date(c.data) >= inicio &&
        new Date(c.data) <= fim,
    );
    setFechForm((f) => ({
      ...f,
      dataInicio,
      dataFim,
      combustivel: relevantes.reduce((s, c) => s + c.combustivel, 0).toFixed(2),
      bandejaEmbalagem: relevantes
        .reduce((s, c) => s + c.bandejaEmbalagem, 0)
        .toFixed(2),
      valesDinheiro: relevantes
        .reduce((s, c) => s + c.valesDinheiro, 0)
        .toFixed(2),
      creditos: relevantes.reduce((s, c) => s + c.creditos, 0).toFixed(2),
      debitosAnteriores: relevantes
        .reduce((s, c) => s + c.debitosAnteriores, 0)
        .toFixed(2),
    }));
  }, [fechForm.produtorId, showFechModal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Se o usuário ajustar as datas manualmente, recalcula os custos
  useEffect(() => {
    if (!fechForm.produtorId || !fechForm.dataInicio || !fechForm.dataFim)
      return;
    const inicio = new Date(fechForm.dataInicio);
    const fim = new Date(fechForm.dataFim + "T23:59:59");
    const relevantes = custosState.filter(
      (c) =>
        c.produtorId === fechForm.produtorId &&
        new Date(c.data) >= inicio &&
        new Date(c.data) <= fim,
    );
    setFechForm((f) => ({
      ...f,
      combustivel: relevantes.reduce((s, c) => s + c.combustivel, 0).toFixed(2),
      bandejaEmbalagem: relevantes
        .reduce((s, c) => s + c.bandejaEmbalagem, 0)
        .toFixed(2),
      valesDinheiro: relevantes
        .reduce((s, c) => s + c.valesDinheiro, 0)
        .toFixed(2),
      creditos: relevantes.reduce((s, c) => s + c.creditos, 0).toFixed(2),
      debitosAnteriores: relevantes
        .reduce((s, c) => s + c.debitosAnteriores, 0)
        .toFixed(2),
    }));
  }, [fechForm.dataInicio, fechForm.dataFim]); // eslint-disable-line react-hooks/exhaustive-deps

  const produtoresAtivos = produtoresState.length;
  const rocasAtivas = rocas.filter((r) => r.status === "ATIVA").length;
  const totalMeeiros = parceirosState.length;

  const filteredColheitas = useMemo(() => {
    if (filterRoca === "todas") return colheitas;
    return colheitas.filter((c) => c.rocaId === filterRoca);
  }, [colheitas, filterRoca]);

  const lancamentosFiltrados = filteredColheitas.length;
  const valorTotalFiltrado = filteredColheitas.reduce(
    (s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco,
    0,
  );
  const qtdTotalCaixas = filteredColheitas.reduce(
    (s, c) => s + c.quantidadeTotal,
    0,
  );
  const valorMedioCaixa =
    qtdTotalCaixas > 0 ? valorTotalFiltrado / qtdTotalCaixas : 0;

  const nowDate = new Date();
  const curMonthColheitas = filteredColheitas.filter((c) => {
    const d = new Date(c.data);
    return (
      d.getFullYear() === nowDate.getFullYear() &&
      d.getMonth() === nowDate.getMonth()
    );
  });
  const producaoMesQtd = curMonthColheitas.reduce(
    (s, c) => s + c.quantidadeTotal,
    0,
  );
  const producaoMesValor = curMonthColheitas.reduce(
    (s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco,
    0,
  );
  const valorMedioCaixaMes =
    producaoMesQtd > 0 ? producaoMesValor / producaoMesQtd : 0;
  const mediaDiaria =
    nowDate.getDate() > 0 ? producaoMesQtd / nowDate.getDate() : 0;

  const { chartData, rocaNames } = useMemo(() => {
    const months: { key: string; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
      const label = d
        .toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })
        .replace(". ", "/")
        .replace(".", "");
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label });
    }
    const names = rocas.map((r) => r.nome);
    const data: ChartRow[] = months.map((m) => {
      const row: ChartRow = { label: m.label };
      rocas.forEach((roca) => {
        row[roca.nome] = colheitas
          .filter((c) => {
            const d = new Date(c.data);
            return (
              `${d.getFullYear()}-${d.getMonth()}` === m.key &&
              c.rocaId === roca.id
            );
          })
          .reduce((s, c) => s + c.quantidadeTotal, 0);
      });
      return row;
    });
    return { chartData: data, rocaNames: names };
  }, [colheitas, rocas]); // eslint-disable-line react-hooks/exhaustive-deps

  const resumoRocas = useMemo(
    () =>
      rocas.map((roca) => {
        const rc = colheitas.filter((c) => c.rocaId === roca.id);
        return {
          codigo: roca.codigo ?? "—",
          nome: roca.nome,
          produtor: roca.produtor?.nome ?? "—",
          lancamentos: rc.length,
          quantidade: rc.reduce((s, c) => s + c.quantidadeTotal, 0),
          valor: rc.reduce((s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco, 0),
          ultimoLancamento: rc[0]?.data ?? null,
        };
      }),
    [colheitas, rocas],
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setShowModal(true);
  }
  function openEdit(r: Roca) {
    setEditing(r);
    setForm({
      codigo: r.codigo ?? "",
      nome: r.nome,
      area: r.area != null ? String(r.area) : "",
      localizacao: r.localizacao ?? "",
      mudasPlantadas: r.mudasPlantadas != null ? String(r.mudasPlantadas) : "",
      cultura: r.cultura ?? "",
      produtorId: r.produtor?.id ?? "",
      status: r.status,
      dataPlantio: r.dataPlantio ? r.dataPlantio.split("T")[0] : "",
      dataColheita: r.dataColheita ? r.dataColheita.split("T")[0] : "",
      observacao: r.observacao ?? "",
    });
    setFormError("");
    setShowModal(true);
  }
  async function handleSave() {
    if (!form.nome.trim()) {
      setFormError("Nome é obrigatório");
      return;
    }
    if (!form.produtorId) {
      setFormError("Produtor é obrigatório");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        codigo: form.codigo.trim() || undefined,
        nome: form.nome.trim(),
        area: form.area || null,
        localizacao: form.localizacao || null,
        mudasPlantadas: form.mudasPlantadas || null,
        cultura: form.cultura || null,
        produtorId: form.produtorId || null,
        status: form.status,
        dataPlantio: form.dataPlantio || null,
        dataColheita: form.dataColheita || null,
        observacao: form.observacao || null,
      };
      const url = editing ? `/api/rocas/${editing.id}` : "/api/rocas";
      const res = await fetch(url, {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      const saved: Roca = await res.json();
      const prod = produtoresState.find(
        (p) => p.id === (saved.produtor?.id || form.produtorId),
      );
      const normalized: Roca = {
        ...saved,
        produtor: prod
          ? { id: prod.id, nome: prod.nome, codigo: prod.codigo }
          : null,
      };
      if (editing) {
        setRocas((prev) =>
          prev.map((r) => (r.id === normalized.id ? normalized : r)),
        );
        toast.success("Roça atualizada", normalized.nome);
      } else {
        setRocas((prev) => [normalized, ...prev]);
        toast.success("Roça criada", normalized.nome);
      }
      setShowModal(false);
    } catch {
      setFormError("Erro ao salvar");
      toast.error("Erro");
    } finally {
      setSaving(false);
    }
  }
  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/rocas/${deleteTarget.id}`, { method: "DELETE" });
      setRocas((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      if (selected?.id === deleteTarget.id) setSelected(null);
      toast.success("Roça excluída", deleteTarget.nome);
      setDeleteTarget(null);
    } catch {
      toast.error("Erro");
    } finally {
      setDeleting(false);
    }
  }
  async function handleAddRegistro() {
    if (!selected) return;
    if (!regForm.descricao.trim()) {
      setRegError("Descrição é obrigatória");
      return;
    }
    setSavingReg(true);
    setRegError("");
    try {
      const res = await fetch(`/api/rocas/${selected.id}/registros`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: regForm.data,
          tipo: regForm.tipo,
          descricao: regForm.descricao.trim(),
          custo: regForm.custo || "0",
        }),
      });
      if (!res.ok) throw new Error();
      const novoReg: Registro = await res.json();
      const upd = { ...selected, registros: [novoReg, ...selected.registros] };
      setSelected(upd);
      setRocas((prev) => prev.map((r) => (r.id === selected.id ? upd : r)));
      setRegForm(emptyRegistro);
    } catch {
      setRegError("Erro");
    } finally {
      setSavingReg(false);
    }
  }
  async function handleDeleteRegistro(registroId: string) {
    if (!selected) return;
    try {
      await fetch(`/api/rocas/${selected.id}/registros`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registroId }),
      });
      const upd = {
        ...selected,
        registros: selected.registros.filter((r) => r.id !== registroId),
      };
      setSelected(upd);
      setRocas((prev) => prev.map((r) => (r.id === selected.id ? upd : r)));
    } catch {
      /* ignore */
    }
  }

  function openCreateProdutor() {
    setEditingProdutor(null);
    setProdutorForm(emptyProdutorForm);
    setProdutorFormError("");
    setShowProdutorModal(true);
  }
  function openEditProdutor(p: Produtor) {
    setEditingProdutor(p);
    setProdutorForm({
      codigo: p.codigo ?? "",
      nome: p.nome,
      tipo: p.tipo,
      cpf: p.cpf ?? "",
      cnpj: p.cnpj ?? "",
      inscricaoEstadual: p.inscricaoEstadual ?? "",
      telefone: p.telefone ?? "",
      endereco: p.endereco ?? "",
    });
    setProdutorFormError("");
    setShowProdutorModal(true);
  }
  async function handleSaveProdutor() {
    if (!produtorForm.nome.trim()) {
      setProdutorFormError("Nome é obrigatório");
      return;
    }
    setSavingProdutor(true);
    setProdutorFormError("");
    try {
      const payload = {
        codigo: produtorForm.codigo.trim() || undefined,
        nome: produtorForm.nome.trim(),
        tipo: produtorForm.tipo,
        cpf: produtorForm.cpf.trim() || undefined,
        cnpj: produtorForm.cnpj.trim() || undefined,
        inscricaoEstadual: produtorForm.inscricaoEstadual.trim() || undefined,
        telefone: produtorForm.telefone.trim() || undefined,
        endereco: produtorForm.endereco.trim() || undefined,
      };
      const url = editingProdutor
        ? `/api/produtores/${editingProdutor.id}`
        : "/api/produtores";
      const res = await fetch(url, {
        method: editingProdutor ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setProdutorFormError(data.error ?? "Erro");
        return;
      }
      const norm = { ...data, parceiros: data.parceiros ?? [] };
      if (editingProdutor) {
        setProdutoresState((prev) =>
          prev.map((p) => (p.id === data.id ? norm : p)),
        );
        // Colheitas, fechamentos e meeiros guardam uma cópia do nome do produtor
        // (vem pronta do servidor para a lista não precisar cruzar tabelas). Sem
        // atualizar essas cópias aqui, o nome só mudava na lista de produtores:
        // relatórios e recibos gerados nesta tela continuavam saindo com o nome
        // antigo até alguém recarregar a página.
        setColheitas((prev) =>
          prev.map((c) =>
            c.produtorId === data.id ? { ...c, produtorNome: data.nome } : c,
          ),
        );
        setFechamentosState((prev) =>
          prev.map((f) =>
            f.produtorId === data.id ? { ...f, produtorNome: data.nome } : f,
          ),
        );
        setParceirosState((prev) =>
          prev.map((p) =>
            p.produtorId === data.id
              ? { ...p, produtorNome: data.nome, produtorCodigo: data.codigo }
              : p,
          ),
        );
        toast.success("Produtor atualizado", data.nome);
      } else {
        setProdutoresState((prev) => [...prev, norm]);
        toast.success("Produtor cadastrado", data.nome);
      }
      setShowProdutorModal(false);
    } catch {
      setProdutorFormError("Erro");
    } finally {
      setSavingProdutor(false);
    }
  }
  async function handleDeleteProdutor() {
    if (!deleteProdutorTarget) return;
    setDeletingProdutor(true);
    try {
      await fetch(`/api/produtores/${deleteProdutorTarget.id}`, {
        method: "DELETE",
      });
      setProdutoresState((prev) =>
        prev.filter((p) => p.id !== deleteProdutorTarget.id),
      );
      toast.success("Produtor excluído", deleteProdutorTarget.nome);
      setDeleteProdutorTarget(null);
    } catch {
      toast.error("Erro");
    } finally {
      setDeletingProdutor(false);
    }
  }

  function openCreateMeeiro() {
    setEditingMeeiro(null);
    setMeeiroForm(emptyMeeiroForm);
    setMeeiroFormError("");
    setShowMeeiroModal(true);
  }
  function openEditMeeiro(m: ParceiroProp) {
    setEditingMeeiro(m);
    setMeeiroForm({
      codigo: m.codigo ?? "",
      produtorId: m.produtorId,
      nome: m.nome,
      nomeFantasia: m.nomeFantasia ?? "",
      cpf: m.cpf ?? "",
      chavePix: m.chavePix ?? "",
      percentual: String(m.percentual),
      valorEmba: String(m.valorEmba ?? 0),
      endereco: m.endereco ?? "",
      telefone: m.telefone ?? "",
    });
    setMeeiroFormError("");
    setShowMeeiroModal(true);
  }
  async function handleSaveMeeiro() {
    if (!meeiroForm.nome.trim()) {
      setMeeiroFormError("Nome é obrigatório");
      return;
    }
    if (!meeiroForm.produtorId) {
      setMeeiroFormError("Produtor é obrigatório");
      return;
    }
    setSavingMeeiro(true);
    setMeeiroFormError("");
    try {
      const payload = {
        codigo: meeiroForm.codigo.trim() || undefined,
        produtorId: meeiroForm.produtorId,
        nome: meeiroForm.nome.trim(),
        nomeFantasia: meeiroForm.nomeFantasia.trim() || undefined,
        cpf: meeiroForm.cpf.trim() || undefined,
        chavePix: meeiroForm.chavePix.trim() || undefined,
        percentual: parseFloat(meeiroForm.percentual) || 0,
        valorEmba: parseFloat(meeiroForm.valorEmba) || 0,
        endereco: meeiroForm.endereco.trim() || undefined,
        telefone: meeiroForm.telefone.trim() || undefined,
      };
      const url = editingMeeiro
        ? `/api/parceiros/${editingMeeiro.id}`
        : "/api/parceiros";
      const res = await fetch(url, {
        method: editingMeeiro ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMeeiroFormError(data.error ?? "Erro");
        return;
      }
      const prod = produtoresState.find((p) => p.id === payload.produtorId);
      const norm: ParceiroProp = {
        id: data.id,
        codigo: data.codigo,
        nome: data.nome,
        nomeFantasia: data.nomeFantasia,
        cpf: data.cpf,
        chavePix: data.chavePix,
        percentual: data.percentual,
        valorEmba: data.valorEmba ?? 0,
        endereco: data.endereco,
        telefone: data.telefone,
        produtorId: data.produtorId,
        produtorNome: prod?.nome ?? "",
        produtorCodigo: prod?.codigo ?? null,
      };
      if (editingMeeiro) {
        setParceirosState((prev) =>
          prev.map((p) => (p.id === norm.id ? norm : p)),
        );
        // Mesma cópia de nome do caso do produtor: a colheita carrega o nome do
        // meeiro, e é dela que saem os relatórios e recibos desta tela.
        setColheitas((prev) =>
          prev.map((c) =>
            c.parceiroId === norm.id
              ? { ...c, parceiroNome: norm.nome, parceiroCodigo: norm.codigo }
              : c,
          ),
        );
        toast.success("Meeiro atualizado", norm.nome);
      } else {
        setParceirosState((prev) => [...prev, norm]);
        toast.success("Meeiro cadastrado", norm.nome);
      }
      setShowMeeiroModal(false);
    } catch {
      setMeeiroFormError("Erro");
    } finally {
      setSavingMeeiro(false);
    }
  }
  // Ao abrir o modal de exclusão, levanta o que está pendurado no meeiro para
  // a decisão ser tomada sabendo o que se perde.
  useEffect(() => {
    if (!deleteMeeiroTarget) return;
    setDeleteMeeiroMovimento(null);
    setDeleteMeeiroCiente(false);
    setDeleteMeeiroError("");
    let cancelado = false;
    fetch(`/api/parceiros/${deleteMeeiroTarget.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelado && d?.movimento) setDeleteMeeiroMovimento(d.movimento);
      })
      .catch(() => {
        if (!cancelado) setDeleteMeeiroError("Não foi possível conferir os lançamentos.");
      });
    return () => {
      cancelado = true;
    };
  }, [deleteMeeiroTarget]);

  async function handleDeleteMeeiro() {
    if (!deleteMeeiroTarget) return;
    const temMovimento = (deleteMeeiroMovimento?.total ?? 0) > 0;
    if (temMovimento && !deleteMeeiroCiente) return;
    setDeletingMeeiro(true);
    setDeleteMeeiroError("");
    try {
      const res = await fetch(
        `/api/parceiros/${deleteMeeiroTarget.id}${temMovimento ? "?force=true" : ""}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setDeleteMeeiroError(data.error ?? "Erro ao excluir meeiro.");
        return;
      }
      const alvo = deleteMeeiroTarget.id;
      setParceirosState((prev) => prev.filter((p) => p.id !== alvo));
      // Espelha localmente o que a rota fez: pagamentos, vales e fechamentos do
      // meeiro somem, e as colheitas continuam existindo sem o vínculo.
      setPagamentosState((prev) => prev.filter((p) => p.parceiroId !== alvo));
      setValesState((prev) => prev.filter((v) => v.parceiroId !== alvo));
      setFechamentosMeeiroState((prev) =>
        prev.filter((f) => f.parceiroId !== alvo),
      );
      setColheitas((prev) =>
        prev.map((c) =>
          c.parceiroId === alvo
            ? { ...c, parceiroId: null, parceiroNome: null, parceiroCodigo: null }
            : c,
        ),
      );
      toast.success("Meeiro excluído", deleteMeeiroTarget.nome);
      setDeleteMeeiroTarget(null);
    } catch {
      setDeleteMeeiroError("Erro de conexão. Tente novamente.");
    } finally {
      setDeletingMeeiro(false);
    }
  }

  function openCreateProduto() {
    setEditingProduto(null);
    setProdutoForm(emptyProdutoForm);
    setProdutoFormError("");
    setShowProdutoModal(true);
  }
  function openEditProduto(p: Produto) {
    setEditingProduto(p);
    setProdutoForm({
      nome: p.nome,
      sku: p.sku ?? "",
      unidade: p.unidade,
      preco: String(p.preco),
      estoqueMinimo: String(p.estoqueMinimo),
      ondeCadastrar: "catalogo",
      produtorId: "",
    });
    setProdutoFormError("");
    setShowProdutoModal(true);
  }
  async function handleSaveProduto() {
    if (!produtoForm.nome.trim()) {
      setProdutoFormError("Nome é obrigatório");
      return;
    }
    setSavingProduto(true);
    setProdutoFormError("");
    try {
      const payload = {
        nome: produtoForm.nome.trim(),
        sku: produtoForm.sku.trim() || undefined,
        unidade: produtoForm.unidade,
        preco: parseFloat(produtoForm.preco) || 0,
        estoqueMinimo: parseFloat(produtoForm.estoqueMinimo) || 0,
      };
      const url = editingProduto
        ? `/api/produtos/${editingProduto.id}`
        : "/api/produtos";
      const res = await fetch(url, {
        method: editingProduto ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setProdutoFormError(data.error ?? "Erro");
        return;
      }
      if (editingProduto) {
        setProdutosState((prev) =>
          prev.map((p) => (p.id === data.id ? data : p)),
        );
        toast.success("Produto atualizado", data.nome);
      } else {
        setProdutosState((prev) => [...prev, data]);
        toast.success("Produto cadastrado", data.nome);
      }
      setShowProdutoModal(false);
    } catch {
      setProdutoFormError("Erro");
    } finally {
      setSavingProduto(false);
    }
  }
  async function handleDeleteProduto() {
    if (!deleteProdutoTarget) return;
    try {
      await fetch(`/api/produtos/${deleteProdutoTarget.id}`, {
        method: "DELETE",
      });
      setProdutosState((prev) =>
        prev.filter((p) => p.id !== deleteProdutoTarget.id),
      );
      toast.success("Produto excluído", deleteProdutoTarget.nome);
      setDeleteProdutoTarget(null);
    } catch {
      toast.error("Erro");
    }
  }

  function openCreateLanc(produtoIdPre?: string) {
    setLancForm({
      ...emptyLancForm,
      produtoId: produtoIdPre ?? "",
      bandejaEmbalagem: embalagemPadrao,
    });
    setLancItems([]);
    setLancError("");
    setShowLancModal(true);
  }
  // Nota já lançada, entre os lançamentos carregados na tela. O servidor
  // confere de novo no banco inteiro; esta conferência é para avisar na hora.
  function notaJaLancadaNaTela(nr: string | null | undefined): Colheita | undefined {
    const chave = normalizarNota(nr);
    if (!chave) return undefined;
    return colheitas.find((c) => normalizarNota(c.nrDoc) === chave);
  }
  function mensagemNotaDaTela(c: Colheita, nr: string) {
    return mensagemNotaRepetida({ nrDoc: c.nrDoc ?? nr, data: c.data, produtor: c.produtorNome });
  }
  function addLancItem() {
    if (!lancForm.produtoId || !lancForm.quantidade) return;
    const prod = produtosState.find((p) => p.id === lancForm.produtoId);
    if (!prod) return;
    const repetida = notaJaLancadaNaTela(lancForm.nrDoc);
    if (repetida) {
      setLancError(mensagemNotaDaTela(repetida, lancForm.nrDoc));
      return;
    }
    setLancError("");
    setLancItems((prev) => [
      ...prev,
      {
        produtoId: lancForm.produtoId,
        produtoNome: prod.nome,
        quantidade: parseFloat(lancForm.quantidade) || 0,
        preco: parseFloat(lancForm.preco) || 0,
        bandeja: parseFloat(lancForm.bandejaEmbalagem) || 0,
        nrDoc: lancForm.nrDoc.trim(),
      },
    ]);
    setLancForm((f) => ({
      ...f,
      produtoId: "",
      quantidade: "",
      preco: "",
      nrDoc: "",
      bandejaEmbalagem: embalagemPadrao,
    }));
  }
  function removeLancItem(idx: number) {
    setLancItems((prev) => prev.filter((_, i) => i !== idx));
  }
  function toggleMeeiro(id: string) {
    setLancForm((f) => ({
      ...f,
      meeiroIds: f.meeiroIds.includes(id)
        ? f.meeiroIds.filter((x) => x !== id)
        : [...f.meeiroIds, id],
    }));
  }
  async function handleSaveLanc() {
    if (!lancForm.produtorId) {
      setLancError("Selecione o produtor");
      return;
    }
    if (lancItems.length === 0) {
      setLancError("Adicione ao menos um produto");
      return;
    }
    // Trava: nota já lançada não entra de novo.
    for (const item of lancItems) {
      const repetida = notaJaLancadaNaTela(item.nrDoc);
      if (repetida) {
        setLancError(mensagemNotaDaTela(repetida, item.nrDoc));
        return;
      }
    }
    // Lançamento sem meeiro, num produtor que tem meeiros, fica 100% do
    // produtor e não entra em fechamento de meeiro nenhum. Foi o que tirou as
    // 23 caixas de 28/09 do fechamento da Valdene — o meeiro não foi marcado
    // (trocar o produtor no formulário também limpa a seleção).
    if (
      meeirosDoProdutor.length > 0 &&
      lancForm.meeiroIds.length === 0 &&
      !window.confirm(
        "Nenhum meeiro foi selecionado. Essas caixas ficam 100% do produtor e não entram no fechamento de nenhum meeiro. Salvar assim mesmo?",
      )
    ) {
      return;
    }
    // Dia que já está dentro de um fechamento: o valor salvo daquele
    // fechamento foi calculado antes, então este lançamento não entra nele.
    // Foi o que aconteceu com a Valdene em 28/09 (lançado 1 minuto depois do
    // fechamento de 28/09 a 02/10 ser criado).
    {
      const dia = lancForm.data;
      const cobre = (f: { dataInicio: string; dataFim: string }) =>
        f.dataInicio.slice(0, 10) <= dia && f.dataFim.slice(0, 10) >= dia;
      const avisos: string[] = [];
      const fp = fechamentosState.find(
        (f) => f.produtorId === lancForm.produtorId && cobre(f),
      );
      if (fp) {
        avisos.push(
          `produtor (${fmtDate(fp.dataInicio)} a ${fmtDate(fp.dataFim)}, ${fp.status})`,
        );
      }
      for (const mid of lancForm.meeiroIds) {
        const fm = fechamentosMeeiroState.find((f) => f.parceiroId === mid && cobre(f));
        if (fm) {
          const nome = parceirosState.find((p) => p.id === mid)?.nome ?? "meeiro";
          avisos.push(
            `${nome} (${fmtDate(fm.dataInicio)} a ${fmtDate(fm.dataFim)}, ${fm.status})`,
          );
        }
      }
      if (
        avisos.length > 0 &&
        !window.confirm(
          `O dia ${fmtDate(dia)} já está em fechamento: ${avisos.join("; ")}.\n\n` +
            "Este lançamento NÃO entra no valor desses fechamentos. Se algum estiver PENDENTE, exclua e faça de novo depois de salvar. Salvar assim mesmo?",
        )
      ) {
        return;
      }
    }
    // Mesmo lançamento salvo de novo (mesma data, produtor, produto,
    // quantidade e meeiro) costuma ser clique repetido — confirma antes.
    {
      const meeirosAlvo = lancForm.meeiroIds.length > 0 ? lancForm.meeiroIds : [null];
      const repetidos = lancItems.filter((item) =>
        meeirosAlvo.some((mid) =>
          colheitas.some(
            (c) =>
              c.data.slice(0, 10) === lancForm.data &&
              c.produtorId === lancForm.produtorId &&
              c.produtoId === item.produtoId &&
              Number(c.quantidadeTotal) === Number(item.quantidade) &&
              (c.parceiroId ?? null) === mid,
          ),
        ),
      );
      if (
        repetidos.length > 0 &&
        !window.confirm(
          `Já existe lançamento igual em ${fmtDate(lancForm.data)} (${repetidos
            .map((i) => `${i.quantidade} cx de ${i.produtoNome}`)
            .join(", ")}). Lançar de novo vai DUPLICAR as caixas. Continuar?`,
        )
      ) {
        return;
      }
    }
    setSavingLanc(true);
    setLancError("");
    try {
      const meeirosSelecionados =
        lancForm.meeiroIds.length > 0
          ? parceirosState.filter((p) => lancForm.meeiroIds.includes(p.id))
          : [null];
      // Uma colheita por produto × meeiro, com o corpo pronto para a API —
      // o mesmo corpo vai para a fila se faltar internet.
      const envios = meeirosSelecionados.flatMap((meeiro) =>
        lancItems.map((item) => {
          const percParceiro = meeiro?.percentual ?? 0;
          return {
            meeiro,
            item,
            corpo: {
              data: lancForm.data,
              rocaId: lancForm.rocaId,
              produtoId: item.produtoId,
              produtorId: lancForm.produtorId,
              parceiroId: meeiro?.id ?? null,
              quantidadeTotal: item.quantidade,
              preco: item.preco,
              bandeja: item.bandeja,
              nrDoc: item.nrDoc || null,
              percParceiro,
              percDono: 100 - percParceiro,
            } as Record<string, unknown>,
          };
        }),
      );
      // A entrada de estoque NÃO é lançada aqui: quem cuida disso é a própria
      // API da colheita (ver lib/estoque-colheita), que faz o mesmo ao editar e
      // ao excluir. Lançar também daqui contava a mesma caixa duas vezes — era
      // o que dobrava o estoque. Além disso, a API desconta o descarte e
      // respeita o estoque vinculado, o que este laço não fazia.
      const bandejaTotalLanc = lancItems.reduce(
        (s, i) => s + (i.bandeja || 0) * i.quantidade,
        0,
      );
      const custoPayload = {
        data: lancForm.data,
        produtorId: lancForm.produtorId || null,
        rocaId: lancForm.rocaId || null,
        combustivel: parseFloat(lancForm.combustivel) || 0,
        bandejaEmbalagem: bandejaTotalLanc,
        valesDinheiro: parseFloat(lancForm.valesDinheiro) || 0,
        creditos: parseFloat(lancForm.creditos) || 0,
        debitosAnteriores: parseFloat(lancForm.debitosAnteriores) || 0,
      };

      // Sem internet: guarda no aparelho o que ainda não foi enviado.
      const guardarSemSinal = (aPartirDe: number) => {
        const nomeProdutor =
          produtoresState.find((p) => p.id === lancForm.produtorId)?.nome ?? "—";
        const caixas = lancItems.reduce((s, i) => s + i.quantidade, 0);
        guardarNaFila({
          resumo: `${fmtDate(lancForm.data)} · ${nomeProdutor} · ${fmtNum(caixas, 0)} cx`,
          colheitas: envios.slice(aPartirDe).map((e) => e.corpo),
          custo: custoPayload,
        });
        toast.success(
          "Sem internet: lançamento guardado no aparelho",
          "Ele será enviado sozinho quando o sinal voltar",
        );
        setShowLancModal(false);
      };
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        guardarSemSinal(0);
        return;
      }

      // O lançamento vai inteiro numa chamada só: o servidor confere a nota
      // repetida antes de gravar e grava tudo ou nada.
      const novos: Colheita[] = [];
      try {
        const res = await fetch("/api/colheita/lote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ colheitas: envios.map((e) => e.corpo) }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }
        const criadas: Colheita[] = await res.json();
        for (let i = 0; i < envios.length; i++) {
          const { meeiro, item } = envios[i];
          const c = criadas[i];
          const roca = rocas.find((r) => r.id === lancForm.rocaId);
          novos.push({
            id: c.id,
            data: c.data,
            rocaId: c.rocaId,
            rocaNome: roca?.nome ?? null,
            rocaCodigo: roca?.codigo ?? null,
            produtoId: c.produtoId,
            produtoNome: item.produtoNome,
            produtorId: c.produtorId,
            produtorNome:
              produtoresState.find((p) => p.id === c.produtorId)?.nome ?? null,
            parceiroId: c.parceiroId,
            parceiroNome: meeiro?.nome ?? null,
            parceiroCodigo: meeiro?.codigo ?? null,
            quantidadeTotal: c.quantidadeTotal,
            preco: c.preco,
            percParceiro: c.percParceiro,
            qualidade: c.qualidade,
            nrDoc: c.nrDoc,
            descarte: c.descarte ?? 0,
            bandeja: c.bandeja ?? 0,
            responsavelId: c.responsavelId ?? null,
            createdAt: c.createdAt,
          });
        }
      } catch (e) {
        if (ehFalhaDeRede(e)) {
          guardarSemSinal(0);
          return;
        }
        throw e;
      }
      setColheitas((prev) => [...novos, ...prev]);
      try {
        const custoRes = await fetch("/api/lancamento-custo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(custoPayload),
        });
        if (custoRes.ok) {
          const c = await custoRes.json();
          setCustosState((prev) => [c, ...prev]);
        }
      } catch (e) {
        if (!ehFalhaDeRede(e)) throw e;
        guardarNaFila({ resumo: `Custos de ${fmtDate(lancForm.data)}`, colheitas: [], custo: custoPayload });
      }
      toast.success("Lançamentos registrados", `${novos.length} item(ns)`);
      setShowLancModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      setLancError(`Erro: ${msg}`);
      toast.error("Erro ao salvar lançamento", msg);
    } finally {
      setSavingLanc(false);
    }
  }

  async function handleDeleteLanc(id: string) {
    try {
      await fetch(`/api/colheita/${id}`, { method: "DELETE" });
      setColheitas((prev) => prev.filter((c) => c.id !== id));
      toast.success("Lançamento excluído");
    } catch {
      toast.error("Erro ao excluir");
    }
    setLancMenuId(null);
  }

  // Valor a receber do meeiro, por período (regra de 2026-11-03):
  //   colheitas dele que ainda não caíram em nenhum fechamento de meeiro
  //   + fechamentos de meeiro PENDENTES (feitos e ainda não pagos)
  //   − adiantamentos (pagamentos avulsos) feitos depois do último fechamento
  //     e ainda não abatidos em fechamento nenhum.
  // O meeiro só fica "Quitado" quando não tem colheita fora de fechamento nem
  // fechamento pendente. Antes o saldo era "tudo que ele já ganhou − tudo que
  // já foi pago", com fórmulas diferentes de cada lado; a diferença acumulada
  // comia as colheitas novas e o meeiro aparecia quitado sem fechamento.
  const pagamentosMeeiros = useMemo(
    () =>
      parceirosState.map((m) => {
        const fechs = fechamentosMeeiroState.filter((f) => f.parceiroId === m.id);
        const periodos = fechs.map((f) => ({
          ini: f.dataInicio.slice(0, 10),
          fim: f.dataFim.slice(0, 10),
        }));
        const abertas = colheitas.filter(
          (c) => c.parceiroId === m.id && !fechamentoDoDia(periodos, c.data.slice(0, 10)),
        );
        const valorAberto = abertas.reduce((s, c) => {
          const caixas = arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100));
          return s + caixas * precoDoMeeiro(c) - caixas * c.bandeja;
        }, 0);
        const pendentes = fechs.filter((f) => f.status !== "PAGO");
        const valorPendentes = pendentes.reduce((s, f) => s + f.valorPago, 0);
        const ultimoFim = periodos.reduce((mx, pr) => (pr.fim > mx ? pr.fim : mx), "");
        const adiantado = pagamentosState
          .filter(
            (p) =>
              p.parceiroId === m.id &&
              p.status === "CONFIRMADO" &&
              !p.fechamentoMeeiroId &&
              p.dataPag.slice(0, 10) > ultimoFim,
          )
          .reduce((s, p) => s + p.valor, 0);
        const saldo = Math.max(0, valorAberto + valorPendentes - adiantado);
        const emAberto = abertas.length > 0 || pendentes.length > 0;
        const temMovimento =
          emAberto ||
          fechs.length > 0 ||
          pagamentosState.some((p) => p.parceiroId === m.id) ||
          colheitas.some((c) => c.parceiroId === m.id);
        return {
          id: m.id,
          nome: m.nome,
          chavePix: m.chavePix,
          valorReceber: saldo,
          emprestimo: 0,
          descEmprestimo: 0,
          valorFinal: saldo,
          temMovimento,
          emAberto,
          valorAberto,
          valorPendentes,
          adiantado,
          pendentesIds: pendentes.map((f) => f.id),
          produtorId: m.produtorId,
          produtorNome: m.produtorNome,
        };
      }),
    [colheitas, parceirosState, pagamentosState, fechamentosMeeiroState],
  );

  const custosPorProdutor = useMemo(() => {
    const map: Record<
      string,
      {
        combustivel: number;
        bandejaEmbalagem: number;
        valesDinheiro: number;
        creditos: number;
        debitosAnteriores: number;
        lancamentos: {
          data: string;
          rocaId: string | null;
          combustivel: number;
          bandejaEmbalagem: number;
          valesDinheiro: number;
          creditos: number;
          debitosAnteriores: number;
        }[];
      }
    > = {};
    for (const c of custosState) {
      if (!c.produtorId) continue;
      if (!map[c.produtorId])
        map[c.produtorId] = {
          combustivel: 0,
          bandejaEmbalagem: 0,
          valesDinheiro: 0,
          creditos: 0,
          debitosAnteriores: 0,
          lancamentos: [],
        };
      map[c.produtorId].combustivel += c.combustivel;
      map[c.produtorId].bandejaEmbalagem += c.bandejaEmbalagem;
      map[c.produtorId].valesDinheiro += c.valesDinheiro;
      map[c.produtorId].creditos += c.creditos;
      map[c.produtorId].debitosAnteriores += c.debitosAnteriores;
      map[c.produtorId].lancamentos.push({
        data: c.data,
        rocaId: c.rocaId,
        combustivel: c.combustivel,
        bandejaEmbalagem: c.bandejaEmbalagem,
        valesDinheiro: c.valesDinheiro,
        creditos: c.creditos,
        debitosAnteriores: c.debitosAnteriores,
      });
    }
    return map;
  }, [custosState]);

  const filteredRocas = useMemo(
    () =>
      rocas.filter(
        (r) =>
          r.nome.toLowerCase().includes(search.toLowerCase()) ||
          (r.localizacao ?? "").toLowerCase().includes(search.toLowerCase()) ||
          (r.produtor?.nome ?? "").toLowerCase().includes(search.toLowerCase()),
      ),
    [rocas, search],
  );
  const filteredProdutores = useMemo(
    () =>
      produtoresState.filter(
        (p) =>
          p.nome.toLowerCase().includes(searchProdutor.toLowerCase()) ||
          (p.codigo ?? "")
            .toLowerCase()
            .includes(searchProdutor.toLowerCase()) ||
          (p.cpf ?? "").includes(searchProdutor) ||
          (p.cnpj ?? "").includes(searchProdutor),
      ),
    [produtoresState, searchProdutor],
  );
  const filteredMeeiros = useMemo(
    () =>
      parceirosState.filter(
        (p) =>
          p.nome.toLowerCase().includes(searchMeeiro.toLowerCase()) ||
          (p.codigo ?? "").toLowerCase().includes(searchMeeiro.toLowerCase()) ||
          (p.cpf ?? "").includes(searchMeeiro),
      ),
    [parceirosState, searchMeeiro],
  );
  const filteredProdutos = useMemo(
    () =>
      produtosState.filter(
        (p) =>
          p.nome.toLowerCase().includes(searchProduto.toLowerCase()) ||
          (p.sku ?? "").toLowerCase().includes(searchProduto.toLowerCase()),
      ),
    [produtosState, searchProduto],
  );
  const fechCalDias = useMemo(() => {
    const { year, month } = fechCalNav;
    const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return { pads: Array(firstDay).fill(0) as number[], days: Array.from({ length: daysInMonth }, (_, i) => i + 1) as number[], year, month };
  }, [fechCalNav]);

  const fecharCalDias = useMemo(() => {
    const { year, month } = fecharCalNav;
    const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return { pads: Array(firstDay).fill(0) as number[], days: Array.from({ length: daysInMonth }, (_, i) => i + 1) as number[], year, month };
  }, [fecharCalNav]);

  // Períodos que o produtor/meeiro já teve fechados. O calendário marcava de
  // verde só a data em que o pagamento foi feito, então os demais dias do
  // período pago ficavam sem marca nenhuma e o usuário os selecionava de novo,
  // gerando um fechamento em cima de colheita já paga.
  const periodosFechadosProdutor = useMemo<PeriodoFechado[]>(
    () =>
      fechamentosState
        .filter(f => f.produtorId === fechForm.produtorId)
        .map(f => ({
          ini: f.dataInicio.slice(0, 10),
          fim: f.dataFim.slice(0, 10),
        })),
    [fechForm.produtorId, fechamentosState],
  );

  const periodosFechadosMeeiro = useMemo<PeriodoFechado[]>(
    () =>
      fecharMeeiroModal
        ? fechamentosMeeiroState
            .filter(f => f.parceiroId === fecharMeeiroModal.id)
            .map(f => ({
              ini: f.dataInicio.slice(0, 10),
              fim: f.dataFim.slice(0, 10),
            }))
        : [],
    [fecharMeeiroModal?.id, fechamentosMeeiroState], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Dias que têm colheita lançada e ainda não caíram em nenhum fechamento —
  // marcados no calendário para o usuário enxergar o que falta acertar.
  const diasAbertosProdutor = useMemo(() => {
    if (!fechForm.produtorId) return new Set<string>();
    return new Set(
      colheitas
        .filter(c => c.produtorId === fechForm.produtorId)
        .map(c => c.data.slice(0, 10))
        .filter(ds => !fechamentoDoDia(periodosFechadosProdutor, ds)),
    );
  }, [fechForm.produtorId, periodosFechadosProdutor, colheitas]);

  const diasAbertosMeeiro = useMemo(() => {
    if (!fecharMeeiroModal) return new Set<string>();
    return new Set(
      colheitas
        .filter(c => c.parceiroId === fecharMeeiroModal.id)
        .map(c => c.data.slice(0, 10))
        .filter(ds => !fechamentoDoDia(periodosFechadosMeeiro, ds)),
    );
  }, [fecharMeeiroModal?.id, periodosFechadosMeeiro, colheitas]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dias com colheita que o período escolhido no modal engloba mas que já foram
  // pagos num fechamento anterior — puxá-los de novo pagaria a mesma colheita
  // duas vezes, então o salvamento fica travado enquanto houver algum.
  const diasJaPagosNoPeriodo = useMemo(() => {
    const { produtorId, dataInicio, dataFim } = fechForm;
    if (!produtorId || !dataInicio || !dataFim) return [] as string[];
    return [
      ...new Set(
        colheitas
          .filter(c => c.produtorId === produtorId)
          .map(c => c.data.slice(0, 10))
          .filter(
            ds =>
              ds >= dataInicio &&
              ds <= dataFim &&
              fechamentoDoDia(periodosFechadosProdutor, ds),
          ),
      ),
    ].sort();
  }, [fechForm.produtorId, fechForm.dataInicio, fechForm.dataFim, colheitas, periodosFechadosProdutor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dias com colheita ainda não paga que ficaram FORA do período escolhido —
  // sem este aviso o fechamento era salvo e a colheita sumia da conta.
  const diasAbertosForaProdutor = useMemo(() => {
    const { produtorId, dataInicio, dataFim } = fechForm;
    if (!produtorId || !dataInicio || !dataFim) return [] as string[];
    return [...diasAbertosProdutor]
      .filter((ds) => ds < dataInicio || ds > dataFim)
      .sort();
  }, [fechForm.produtorId, fechForm.dataInicio, fechForm.dataFim, diasAbertosProdutor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mesma trava do produtor, para o meeiro: aqui o período nem vem do
  // calendário, é digitado à mão nos dois campos de data, então é ainda mais
  // fácil esticar o intervalo por cima de um fechamento já pago.
  const diasJaPagosNoPeriodoMeeiro = useMemo(() => {
    if (!fecharMeeiroModal || !fecharDataInicio || !fecharDataFim) return [] as string[];
    return [
      ...new Set(
        colheitas
          .filter(c => c.parceiroId === fecharMeeiroModal.id)
          .map(c => c.data.slice(0, 10))
          .filter(
            ds =>
              ds >= fecharDataInicio &&
              ds <= fecharDataFim &&
              fechamentoDoDia(periodosFechadosMeeiro, ds),
          ),
      ),
    ].sort();
  }, [fecharMeeiroModal?.id, fecharDataInicio, fecharDataFim, colheitas, periodosFechadosMeeiro]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vale em aberto é dívida do produtor, então o padrão é abater no fechamento.
  // Os checkboxes vinham vazios e, quando o usuário não marcava, o recibo saía
  // com "Empr. em aberto" cheio e "Abatim. emprést." zerado — o empréstimo
  // simplesmente não descontava.
  useEffect(() => {
    if (!showFechModal) return;
    setFechValesSelecionados(
      valesState
        .filter(v => v.produtorId === fechForm.produtorId && v.status === "ABERTO")
        .map(v => v.id),
    );
  }, [showFechModal, fechForm.produtorId]); // eslint-disable-line react-hooks/exhaustive-deps

  // O calendário abria sempre no mês corrente, então os dias marcados ficavam
  // fora de vista quando os lançamentos em aberto eram de meses anteriores —
  // dava a impressão de que a marcação não funcionava. Ao abrir o modal (ou
  // trocar o produtor), pula para o mês do lançamento em aberto mais antigo.
  // Depois disso a navegação manual manda, porque as deps não mudam mais.
  useEffect(() => {
    if (!showFechModal) return;
    const primeiro = [...diasAbertosProdutor].sort()[0];
    if (!primeiro) return;
    const [ano, mes] = primeiro.split("-").map(Number);
    setFechCalNav({ year: ano, month: mes - 1 });
  }, [showFechModal, fechForm.produtorId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!fecharMeeiroModal) return;
    const primeiro = [...diasAbertosMeeiro].sort()[0];
    if (!primeiro) return;
    const [ano, mes] = primeiro.split("-").map(Number);
    setFecharCalNav({ year: ano, month: mes - 1 });
  }, [fecharMeeiroModal?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const mesesAbertosProdutor = useMemo(
    () => mesesComAberto(diasAbertosProdutor),
    [diasAbertosProdutor],
  );
  const mesesAbertosMeeiro = useMemo(
    () => mesesComAberto(diasAbertosMeeiro),
    [diasAbertosMeeiro],
  );

  const filteredLanc = useMemo(() => {
    const busca = searchLanc.toLowerCase();
    const lista = colheitas.filter((c) => {
      // Busca livre (roça, meeiro ou produto) — só quando há texto digitado.
      if (busca) {
        const casa =
          (c.produtorNome ?? "").toLowerCase().includes(busca) ||
          (c.parceiroNome ?? "").toLowerCase().includes(busca) ||
          c.produtoNome.toLowerCase().includes(busca);
        if (!casa) return false;
      }
      // c.data é ISO ("2026-07-28T..."); o input de data manda "AAAA-MM-DD",
      // então comparar os 10 primeiros caracteres já resolve o intervalo.
      const dia = c.data.slice(0, 10);
      if (lancFiltroDe && dia < lancFiltroDe) return false;
      if (lancFiltroAte && dia > lancFiltroAte) return false;
      if (lancFiltroProdutor && c.produtorId !== lancFiltroProdutor) return false;
      if (lancFiltroMeeiro && c.parceiroId !== lancFiltroMeeiro) return false;
      if (lancFiltroProduto && c.produtoId !== lancFiltroProduto) return false;
      return true;
    });
    return lista.sort((a, b) =>
      lancOrdemAsc ? a.data.localeCompare(b.data) : b.data.localeCompare(a.data),
    );
  }, [
    colheitas,
    searchLanc,
    lancFiltroDe,
    lancFiltroAte,
    lancFiltroProdutor,
    lancFiltroMeeiro,
    lancFiltroProduto,
    lancOrdemAsc,
  ]);

  const lancFiltrosAtivos =
    (lancFiltroDe ? 1 : 0) +
    (lancFiltroAte ? 1 : 0) +
    (lancFiltroProdutor ? 1 : 0) +
    (lancFiltroMeeiro ? 1 : 0) +
    (lancFiltroProduto ? 1 : 0);

  function limparLancFiltros() {
    setLancFiltroDe("");
    setLancFiltroAte("");
    setLancFiltroProdutor("");
    setLancFiltroMeeiro("");
    setLancFiltroProduto("");
  }

  // Só os meeiros do produtor selecionado, quando há um; senão, todos.
  const meeirosParaFiltro = useMemo(
    () =>
      lancFiltroProdutor
        ? parceirosState.filter((p) => p.produtorId === lancFiltroProdutor)
        : parceirosState,
    [parceirosState, lancFiltroProdutor],
  );

  const meeirosDoProdutor = useMemo(
    () => parceirosState.filter((p) => p.produtorId === lancForm.produtorId),
    [parceirosState, lancForm.produtorId],
  );
  const rocasDoProdutor = useMemo(
    () => rocas.filter((r) => r.produtor?.id === lancForm.produtorId),
    [rocas, lancForm.produtorId],
  );

  function abrirJanela(html: string) {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 400);
  }

  const estiloRel = `<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;padding:24px;color:#111827}h1{font-size:18px;color:#2d3561;margin-bottom:4px}.sub{font-size:12px;color:#6b7280;margin-bottom:20px}table{width:100%;border-collapse:collapse;font-size:13px}th{background:#f3f4f6;padding:8px 10px;text-align:left;font-weight:700;color:#374151}td{padding:8px 10px;border-bottom:1px solid #f3f4f6}.bold{font-weight:700}@media print{body{padding:0}}</style>`;

  function filtrarNotasColheitas() {
    return colheitas.filter((c) => {
      if (notasProdId && c.produtorId !== notasProdId) return false;
      if (notasRocaId && c.rocaId !== notasRocaId) return false;
      if (notasProdutoId && c.produtoId !== notasProdutoId) return false;
      if (notasDateI && c.data < notasDateI) return false;
      if (notasDateF && c.data > notasDateF + "T23:59:59") return false;
      return true;
    });
  }

  function gerarNotasLancamento() {
    const dados = filtrarNotasColheitas();
    const total = dados.reduce((s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco, 0);
    const rows =
      dados.length === 0
        ? `<tr><td colspan="8" style="text-align:center;padding:24px;color:#9ca3af">Nenhum lançamento encontrado</td></tr>`
        : dados
            .map(
              (c) =>
                `<tr><td>${fmtDate(c.data)}</td><td>${c.rocaNome ?? "—"}</td><td>${c.produtoNome}</td><td>${c.bandeja > 0 ? fmtCurrency(c.bandeja) : "—"}</td><td>${fmtNum(c.quantidadeTotal, 0)}</td><td>${c.descarte > 0 ? fmtNum(c.descarte, 0) : "0"}</td><td>${fmtCurrency(c.preco)}</td><td class="bold">${fmtCurrency((c.quantidadeTotal - c.descarte) * c.preco)}</td></tr>`,
            )
            .join("");
    abrirJanela(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Notas de Lançamento</title>${estiloRel}</head><body><h1>Notas de Lançamento</h1><p class="sub">Gerado em ${new Date().toLocaleString("pt-BR")}</p><table><thead><tr><th>Data</th><th>Roça</th><th>Produto</th><th>Embalagem</th><th>Qtde</th><th>Descarte</th><th>Valor Unit.</th><th>Total</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="7" class="bold" style="padding:10px">Total</td><td class="bold" style="padding:10px">${fmtCurrency(total)}</td></tr></tfoot></table></body></html>`,
    );
  }

  function gerarRelatorioGeral() {
    const dados = filtrarNotasColheitas();
    const total = dados.reduce((s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco, 0);
    const rows =
      dados.length === 0
        ? `<tr><td colspan="11" style="text-align:center;padding:24px;color:#9ca3af">Nenhum lançamento encontrado</td></tr>`
        : dados
            .map((c) => {
              const vm = arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * c.preco;
              return `<tr><td>${fmtDate(c.data)}</td><td>${c.rocaNome ?? "—"}</td><td>${c.produtoNome}</td><td>${c.bandeja > 0 ? fmtCurrency(c.bandeja) : "—"}</td><td>${fmtNum(c.quantidadeTotal, 0)}</td><td>${c.descarte > 0 ? fmtNum(c.descarte, 0) : "0"}</td><td>${fmtCurrency(c.preco)}</td><td>${c.parceiroNome ?? "—"}</td><td>${c.percParceiro}%</td><td>${fmtCurrency(vm)}</td><td class="bold">${fmtCurrency((c.quantidadeTotal - c.descarte) * c.preco)}</td></tr>`;
            })
            .join("");
    abrirJanela(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Relatório Geral de Lançamentos</title>${estiloRel}</head><body><h1>Relatório Geral de Lançamentos</h1><p class="sub">Gerado em ${new Date().toLocaleString("pt-BR")}</p><table><thead><tr><th>Data</th><th>Roça</th><th>Produto</th><th>Embalagem</th><th>Qtde</th><th>Descarte</th><th>Valor Unit.</th><th>Meeiro</th><th>%</th><th>Valor Meeiro</th><th>Total</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="10" class="bold" style="padding:10px">Total</td><td class="bold" style="padding:10px">${fmtCurrency(total)}</td></tr></tfoot></table></body></html>`,
    );
  }

  function gerarRelatorioMeeiro(
    forceMeeiroId?: string,
    forceMeeiroNome?: string,
  ) {
    const id = forceMeeiroId ?? meeiroRelId;
    const dados = colheitas.filter((c) => {
      if (id && c.parceiroId !== id) return false;
      if (meeiroRelDateI && c.data < meeiroRelDateI) return false;
      if (meeiroRelDateF && c.data > meeiroRelDateF + "T23:59:59") return false;
      return true;
    });
    const meeiroObj = parceirosState.find((p) => p.id === id);
    const meeiroNome = forceMeeiroNome ?? meeiroObj?.nome;
    const valorEmba = meeiroObj?.valorEmba ?? 0;
    const totalBruto = dados.reduce(
      (s, c) => s + arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * precoDoMeeiro(c),
      0,
    );
    const totalEmba = dados.reduce(
      (s, c) => s + valorEmba * arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)),
      0,
    );
    const totalLiquido = totalBruto - totalEmba;
    const rows =
      dados.length === 0
        ? `<tr><td colspan="10" style="text-align:center;padding:24px;color:#9ca3af">Nenhum lançamento encontrado</td></tr>`
        : dados
            .map((c) => {
              const vm = arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * precoDoMeeiro(c);
              const de = valorEmba * arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100));
              return `<tr><td>${fmtDate(c.data)}</td><td>${c.rocaNome ?? "—"}</td><td>${c.produtoNome}</td><td>${c.bandeja > 0 ? fmtCurrency(c.bandeja) : "—"}</td><td>${fmtNum(c.quantidadeTotal, 0)}</td><td>${c.descarte > 0 ? fmtNum(c.descarte, 0) : "0"}</td><td>${fmtCurrency(precoDoMeeiro(c))}</td><td>${c.percParceiro}%</td><td class="bold">${fmtCurrency(vm)}</td><td style="color:#e87320">- ${fmtCurrency(de)}</td></tr>`;
            })
            .join("");
    const percLabel = dados[0]?.percParceiro ?? 0;
    const embaFooter =
      totalEmba > 0
        ? `<tr><td colspan="9" style="padding:6px 10px;font-size:11px;color:#6b7280;text-align:right">Desc. Embalagens (R$ ${fmtNum(valorEmba, 2)}/cx × ${percLabel}%)</td><td style="padding:6px 10px;color:#e87320;font-weight:700">- ${fmtCurrency(totalEmba)}</td></tr>`
        : "";
    abrirJanela(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Lançamentos de Meeiro${meeiroNome ? " - " + meeiroNome : ""}</title>${estiloRel}</head><body><h1>Lançamentos de Meeiro${meeiroNome ? ": " + meeiroNome : ""}</h1><p class="sub">Gerado em ${new Date().toLocaleString("pt-BR")}</p><table><thead><tr><th>Data</th><th>Roça</th><th>Produto</th><th>Embalagem</th><th>Qtde</th><th>Descarte</th><th>Valor Unit.</th><th>%</th><th>Valor Meeiro</th><th>Desc. Emba.</th></tr></thead><tbody>${rows}</tbody><tfoot>${embaFooter}<tr><td colspan="9" class="bold" style="padding:10px">Líquido a receber</td><td class="bold" style="padding:10px">${fmtCurrency(totalLiquido)}</td></tr></tfoot></table></body></html>`,
    );
  }

  function gerarComprovante(p: NonNullable<typeof pagarModal>) {
    const dados = colheitas.filter((c) => c.parceiroId === p.id);
    const meeiro = parceirosState.find((m) => m.id === p.id);
    const valorEmba = meeiro?.valorEmba ?? 0;
    const totalEmba = dados.reduce(
      (s, c) => s + valorEmba * arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)),
      0,
    );
    const liquidoFinal = p.valorFinal - totalEmba;
    const totalQtd = dados.reduce((s, c) => s + c.quantidadeTotal, 0);
    const percLabel = dados[0]?.percParceiro ?? 0;
    const rows = dados
      .map(
        (c) =>
          `<tr><td>${fmtDate(c.data)}</td><td>${c.rocaNome ?? "—"}</td><td>${c.produtoNome}</td><td>${c.bandeja > 0 ? fmtCurrency(c.bandeja) : "—"}</td><td>${fmtNum(c.quantidadeTotal, 0)}</td><td>${c.descarte > 0 ? fmtNum(c.descarte, 0) : "0"}</td><td>${fmtCurrency(precoDoMeeiro(c))}</td><td>${c.percParceiro}%</td><td class="bold">${fmtCurrency(arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * precoDoMeeiro(c))}</td></tr>`,
      )
      .join("");
    const embaRow =
      totalEmba > 0
        ? `<tr><td colspan="7" style="padding:8px 10px;text-align:right;font-size:11px;color:#6b7280">Desc. Embalagens (R$ ${fmtNum(valorEmba, 2)}/cx × ${fmtNum(totalQtd, 0)} cx × ${percLabel}%)</td><td colspan="2" class="bold" style="padding:8px 10px;color:#e87320">- ${fmtCurrency(totalEmba)}</td></tr>`
        : "";
    abrirJanela(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Comprovante de Pagamento - ${p.nome}</title>${estiloRel}</head><body><h1>Comprovante de Pagamento</h1><p class="sub">Meeiro: ${p.nome} | Data: ${fmtDate(pagarData)} | Forma: ${pagarFormaPag}${pagarConta ? " — " + pagarConta : ""}${pagarObs ? " | Obs: " + pagarObs : ""}</p><table><thead><tr><th>Data</th><th>Roça</th><th>Produto</th><th>Embalagem</th><th>Qtde</th><th>Descarte</th><th>Valor Unit.</th><th>%</th><th>Valor Meeiro</th></tr></thead><tbody>${rows || '<tr><td colspan="9" style="text-align:center;padding:24px;color:#9ca3af">Nenhum lançamento</td></tr>'}</tbody><tfoot>${embaRow}<tr><td colspan="3" class="bold" style="padding:10px">PIX: ${p.chavePix ?? "—"}</td><td colspan="5" class="bold" style="padding:10px">Emprést. desc.: ${fmtCurrency(p.descEmprestimo)}</td><td class="bold" style="padding:10px">Líquido: ${fmtCurrency(liquidoFinal)}</td></tr></tfoot></table></body></html>`,
    );
  }

  function gerarRelatorioRepasse() {
    const dados = colheitas.filter((c) => {
      if (repParcId && c.parceiroId !== repParcId) return false;
      if (repDateI && c.data < repDateI) return false;
      if (repDateF && c.data > repDateF + "T23:59:59") return false;
      if (repRocaId && c.rocaId !== repRocaId) return false;
      return true;
    });
    const parc = parceirosState.find((p) => p.id === repParcId);
    const totalRep = dados.reduce(
      (s, c) => s + arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * precoDoMeeiro(c),
      0,
    );
    const rows =
      dados.length === 0
        ? `<tr><td colspan="8" style="text-align:center;padding:24px;color:#9ca3af">Nenhum registro encontrado</td></tr>`
        : dados
            .map(
              (c) =>
                `<tr><td>${c.parceiroNome ?? "—"}</td><td>${fmtDate(c.data)}</td><td>${c.rocaNome ?? "—"}</td><td>${c.produtoNome}</td><td>${fmtNum(c.quantidadeTotal, 0)}</td><td>${c.descarte > 0 ? fmtNum(c.descarte, 0) : "0"}</td><td>${c.percParceiro}%</td><td class="bold">${fmtCurrency(arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * precoDoMeeiro(c))}</td></tr>`,
            )
            .join("");
    abrirJanela(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Repasse ao Parceiro${parc ? " - " + parc.nome : ""}</title>${estiloRel}</head><body><h1>Relatório de Repasse ao Parceiro${parc ? ": " + parc.nome : ""}</h1><p class="sub">Gerado em ${new Date().toLocaleString("pt-BR")}</p><table><thead><tr><th>Meeiro</th><th>Data</th><th>Roça</th><th>Produto</th><th>Qtde</th><th>Descarte</th><th>%</th><th>Valor Repasse</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="7" class="bold" style="padding:10px">Total</td><td class="bold" style="padding:10px">${fmtCurrency(totalRep)}</td></tr></tfoot></table></body></html>`,
    );
  }

  function gerarRelatorioEmprestimos() {
    const dadosFiltrados = pagamentosMeeiros.filter((m) => {
      if (empRocaId)
        return colheitas.some(
          (c) => c.parceiroId === m.id && c.rocaId === empRocaId,
        );
      return true;
    });
    const rows =
      dadosFiltrados.length === 0
        ? `<tr><td colspan="5" style="text-align:center;padding:24px;color:#9ca3af">Nenhum empréstimo registrado</td></tr>`
        : dadosFiltrados
            .map(
              (m) =>
                `<tr><td>${m.nome}</td><td>${m.chavePix ?? "—"}</td><td class="bold">${fmtCurrency(m.emprestimo)}</td><td>${fmtCurrency(m.descEmprestimo)}</td><td class="bold">${fmtCurrency(m.valorFinal)}</td></tr>`,
            )
            .join("");
    abrirJanela(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Empréstimos de Meeiros</title>${estiloRel}</head><body><h1>Relatório de Empréstimos de Meeiros</h1><p class="sub">Gerado em ${new Date().toLocaleString("pt-BR")}</p><table><thead><tr><th>Meeiro</th><th>Chave PIX</th><th>Empréstimo</th><th>Desc. Empréstimo</th><th>Valor Final</th></tr></thead><tbody>${rows}</tbody></table></body></html>`,
    );
  }

  return (
    <div className="rocas-page" style={{ background: BG, minHeight: "100vh" }}>
      <div className="rocas-cabecalho" style={{ marginBottom: 20 }}>
        <h1
          style={{
            fontSize: 26,
            fontWeight: 700,
            color: NAVY,
            margin: 0,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span style={{ fontSize: 26 }}>🌾</span> Controle de Roça
        </h1>
        <p
          style={{
            fontSize: 13,
            color: "#6b7280",
            marginTop: 4,
            marginBottom: 0,
          }}
        >
          Cadastros de produtor, roça, meeiro, produtos e lançamento da produção
        </p>
      </div>

      <div
        className="rocas-abas"
        style={{
          display: "flex",
          borderBottom: "2px solid #e5e7eb",
          marginBottom: 28,
          overflowX: "auto",
        }}
      >
        {tabsVisiveis.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "10px 18px",
              border: "none",
              background: "none",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: activeTab === tab.id ? 700 : 500,
              color: activeTab === tab.id ? NAVY : "#6b7280",
              borderBottom:
                activeTab === tab.id
                  ? `3px solid ${NAVY}`
                  : "3px solid transparent",
              marginBottom: -2,
              whiteSpace: "nowrap",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "resumo" && <ResumoTab />}

      {activeTab === "dashboard" && (
        <div>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              marginBottom: 20,
            }}
          >
            <div style={{ position: "relative" }}>
              <select
                value={filterRoca}
                onChange={(e) => setFilterRoca(e.target.value)}
                style={{
                  appearance: "none",
                  background: "#fff",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 34px 8px 14px",
                  fontSize: 13,
                  color: NAVY,
                  cursor: "pointer",
                  fontWeight: 500,
                  outline: "none",
                }}
              >
                <option value="todas">Todas as roças</option>
                {rocas.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome}
                  </option>
                ))}
              </select>
              <FontAwesomeIcon
                icon={faChevronDown}
                style={{
                  fontSize: 14,
                  position: "absolute",
                  right: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#6b7280",
                  pointerEvents: "none",
                }}
              />
            </div>
          </div>

          <div className="kpi-grid-4">
            {[
              {
                label: "Produtores ativos",
                value: produtoresAtivos,
                icon: (
                  <FontAwesomeIcon icon={faUsers} style={{ fontSize: 20 }} />
                ),
                color: BLUE,
              },
              {
                label: "Roças ativas",
                value: rocasAtivas,
                icon: (
                  <FontAwesomeIcon icon={faLeaf} style={{ fontSize: 20 }} />
                ),
                color: GREEN,
              },
              {
                label: "Lançamentos filtrados",
                value: lancamentosFiltrados,
                icon: (
                  <FontAwesomeIcon
                    icon={faFileLines}
                    style={{ fontSize: 20 }}
                  />
                ),
                color: ORANGE,
              },
              {
                label: "Valor total filtrado",
                value: fmtCurrency(valorTotalFiltrado),
                icon: (
                  <FontAwesomeIcon
                    icon={faDollarSign}
                    style={{ fontSize: 20 }}
                  />
                ),
                color: TEAL,
              },
            ].map((kpi, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                style={{
                  background: "#fff",
                  borderRadius: 12,
                  padding: "18px 20px",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "#6b7280",
                      marginBottom: 6,
                      fontWeight: 500,
                    }}
                  >
                    {kpi.label}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: NAVY }}>
                    {kpi.value}
                  </div>
                </div>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: "50%",
                    background: kpi.color + "18",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <span style={{ color: kpi.color }}>{kpi.icon}</span>
                </div>
              </motion.div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 20,
              marginBottom: 20,
            }}
          >
            <div
              style={{
                background: "#fff",
                borderRadius: 12,
                padding: 20,
                boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  marginBottom: 16,
                }}
              >
                <div>
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: NAVY,
                      margin: 0,
                    }}
                  >
                    Visão geral da produção
                  </h3>
                  <p
                    style={{
                      fontSize: 12,
                      color: "#6b7280",
                      margin: "4px 0 0",
                    }}
                  >
                    Resumo rápido para acompanhar o status operacional da roça.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("lancamentos")}
                  style={{
                    background: "#fff",
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "6px 14px",
                    fontSize: 12,
                    color: "#374151",
                    cursor: "pointer",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                  }}
                >
                  Ver lançamentos
                </button>
              </div>
              {/* Cards totais */}
              <div className="grid-3" style={{ gap: 10, marginBottom: 16 }}>
                {[
                  {
                    label: "Lançamentos filtrados",
                    value: fmtNum(lancamentosFiltrados, 0),
                  },
                  {
                    label: "Quantidade total de caixas",
                    value: fmtNum(qtdTotalCaixas, 0),
                  },
                  { label: "Meeiros cadastrados", value: totalMeeiros },
                ].map((item, i) => (
                  <div
                    key={i}
                    style={{
                      background: "#f8fafc",
                      borderRadius: 10,
                      padding: "14px 16px",
                      border: "1px solid #e5e7eb",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        color: "#6b7280",
                        marginBottom: 6,
                      }}
                    >
                      {item.label}
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: NAVY }}>
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Breakdown por produto */}
              {(() => {
                const porProduto = filteredColheitas.reduce<
                  Record<string, { nome: string; qtd: number; valor: number }>
                >((acc, c) => {
                  if (!acc[c.produtoId])
                    acc[c.produtoId] = {
                      nome: c.produtoNome,
                      qtd: 0,
                      valor: 0,
                    };
                  acc[c.produtoId].qtd += c.quantidadeTotal;
                  acc[c.produtoId].valor += (c.quantidadeTotal - c.descarte) * c.preco;
                  return acc;
                }, {});
                const rows = Object.values(porProduto).sort(
                  (a, b) => b.valor - a.valor,
                );
                if (rows.length === 0) return null;
                return (
                  <div
                    style={{ borderTop: "1px solid #e5e7eb", paddingTop: 14 }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#6b7280",
                        marginBottom: 10,
                      }}
                    >
                      Por produto
                    </div>
                    <table
                      style={{
                        width: "100%",
                        borderCollapse: "collapse",
                        fontSize: 13,
                      }}
                    >
                      <thead>
                        <tr style={{ borderBottom: "1.5px solid #e5e7eb" }}>
                          {[
                            "Produto",
                            "Qtde (cx)",
                            "Valor total",
                            "Preço médio/cx",
                          ].map((h) => (
                            <th
                              key={h}
                              style={{
                                padding: "6px 10px",
                                textAlign: h === "Produto" ? "left" : "right",
                                color: "#6b7280",
                                fontWeight: 600,
                                fontSize: 11,
                              }}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr
                            key={i}
                            style={{
                              borderBottom: "1px solid #f3f4f6",
                              background: i % 2 === 0 ? "#fff" : "#fafafa",
                            }}
                          >
                            <td
                              style={{
                                padding: "9px 10px",
                                fontWeight: 600,
                                color: NAVY,
                                textTransform: "uppercase",
                                fontSize: 12,
                              }}
                            >
                              {r.nome}
                            </td>
                            <td
                              style={{
                                padding: "9px 10px",
                                textAlign: "right",
                                color: "#374151",
                              }}
                            >
                              {fmtNum(r.qtd, 0)}
                            </td>
                            <td
                              style={{
                                padding: "9px 10px",
                                textAlign: "right",
                                color: GREEN,
                                fontWeight: 600,
                              }}
                            >
                              {fmtCurrency(r.valor)}
                            </td>
                            <td
                              style={{
                                padding: "9px 10px",
                                textAlign: "right",
                                color: NAVY,
                                fontWeight: 700,
                              }}
                            >
                              {fmtCurrency(r.qtd > 0 ? r.valor / r.qtd : 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr
                          style={{
                            borderTop: "2px solid #e5e7eb",
                            background: "#f8fafc",
                          }}
                        >
                          <td
                            style={{
                              padding: "9px 10px",
                              fontWeight: 700,
                              color: NAVY,
                              fontSize: 12,
                            }}
                          >
                            Total geral
                          </td>
                          <td
                            style={{
                              padding: "9px 10px",
                              textAlign: "right",
                              fontWeight: 700,
                              color: NAVY,
                            }}
                          >
                            {fmtNum(qtdTotalCaixas, 0)}
                          </td>
                          <td
                            style={{
                              padding: "9px 10px",
                              textAlign: "right",
                              fontWeight: 700,
                              color: GREEN,
                            }}
                          >
                            {fmtCurrency(valorTotalFiltrado)}
                          </td>
                          <td
                            style={{
                              padding: "9px 10px",
                              textAlign: "right",
                              fontWeight: 700,
                              color: "#6b7280",
                              fontSize: 11,
                              fontStyle: "italic",
                            }}
                          >
                            —
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                );
              })()}
            </div>

            <div
              style={{
                background: "#fff",
                borderRadius: 12,
                padding: 20,
                boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  marginBottom: 16,
                }}
              >
                <div>
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: NAVY,
                      margin: 0,
                    }}
                  >
                    Plantio, colheita e produtividade
                  </h3>
                  <p
                    style={{
                      fontSize: 12,
                      color: "#6b7280",
                      margin: "4px 0 0",
                    }}
                  >
                    Datas de plantio e início da colheita, mudas plantadas,
                    quantidade colhida e colheita por pé (mesmo filtro de roça
                    do topo).
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("rocas")}
                  style={{
                    background: "#fff",
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "6px 14px",
                    fontSize: 12,
                    color: "#374151",
                    cursor: "pointer",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                  }}
                >
                  Editar roças
                </button>
              </div>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 12,
                }}
              >
                <thead>
                  <tr style={{ borderBottom: "1.5px solid #e5e7eb" }}>
                    {[
                      "Roça",
                      "Data do plantio",
                      "Início da colheita",
                      "Mudas plantadas",
                      "Qtd. colhida",
                      "Colheita por pé",
                    ].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: "8px",
                          textAlign: "left",
                          color: "#6b7280",
                          fontWeight: 600,
                          fontSize: 12,
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rocas.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          textAlign: "center",
                          padding: "16px 0",
                          color: "#9ca3af",
                        }}
                      >
                        Nenhuma roça cadastrada
                      </td>
                    </tr>
                  )}
                  {rocas
                    .filter(
                      (r) => filterRoca === "todas" || r.id === filterRoca,
                    )
                    .map((r) => {
                      const qtd = colheitas
                        .filter((c) => c.rocaId === r.id)
                        .reduce((s, c) => s + c.quantidadeTotal, 0);
                      const colhidaPe =
                        r.mudasPlantadas && r.mudasPlantadas > 0
                          ? qtd / r.mudasPlantadas
                          : 0;
                      return (
                        <tr
                          key={r.id}
                          style={{ borderBottom: "1px solid #f3f4f6" }}
                        >
                          <td
                            style={{
                              padding: "12px 8px",
                              fontWeight: 600,
                              color: BLUE,
                              fontSize: 13,
                            }}
                          >
                            {r.codigo ? `${r.codigo} – ${r.nome}` : r.nome}
                          </td>
                          <td
                            style={{
                              padding: "12px 8px",
                              color: "#374151",
                              fontSize: 13,
                            }}
                          >
                            {fmtDate(r.dataPlantio)}
                          </td>
                          <td
                            style={{
                              padding: "12px 8px",
                              color: "#374151",
                              fontSize: 13,
                            }}
                          >
                            {fmtDate(r.dataColheita)}
                          </td>
                          <td
                            style={{
                              padding: "12px 8px",
                              color: "#374151",
                              fontSize: 13,
                            }}
                          >
                            {r.mudasPlantadas != null
                              ? fmtNum(r.mudasPlantadas, 0)
                              : "—"}
                          </td>
                          <td
                            style={{
                              padding: "12px 8px",
                              color: "#374151",
                              fontSize: 13,
                            }}
                          >
                            {fmtNum(qtd, 0)}
                          </td>
                          <td
                            style={{
                              padding: "12px 8px",
                              color: "#374151",
                              fontSize: 13,
                            }}
                          >
                            {colhidaPe > 0 ? fmtNum(colhidaPe, 3) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
              <p
                style={{
                  fontSize: 11,
                  color: "#9ca3af",
                  margin: "12px 0 0",
                  fontStyle: "italic",
                }}
              >
                Colheita por pé: média (total colhido ÷ pés nos lançamentos, ou
                ÷ mudas se não houver pés informados).
              </p>
            </div>
          </div>

          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: 20,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              marginBottom: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                marginBottom: 16,
              }}
            >
              <div>
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: NAVY,
                    margin: 0,
                  }}
                >
                  Produção por período
                </h3>
                <p
                  style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}
                >
                  Últimos 6 meses: quantidade de caixas (soma das quantidades
                  dos lançamentos) por roça. Mesmos filtros de roça do topo e o
                  resumo das roças abaixo.
                </p>
              </div>
              <div style={{ position: "relative" }}>
                <select
                  style={{
                    appearance: "none",
                    background: "#fff",
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "6px 30px 6px 12px",
                    fontSize: 12,
                    color: "#374151",
                    cursor: "pointer",
                    fontWeight: 500,
                    outline: "none",
                  }}
                >
                  <option>Todos os meses</option>
                </select>
                <FontAwesomeIcon
                  icon={faChevronDown}
                  style={{
                    fontSize: 12,
                    position: "absolute",
                    right: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#6b7280",
                    pointerEvents: "none",
                  }}
                />
              </div>
            </div>
            <BarChart data={chartData} keys={rocaNames} colors={CHART_COLORS} />
            <div
              style={{
                display: "flex",
                gap: 14,
                flexWrap: "wrap",
                marginTop: 12,
                justifyContent: "center",
              }}
            >
              {rocaNames.map((name, i) => (
                <div
                  key={name}
                  style={{ display: "flex", alignItems: "center", gap: 5 }}
                >
                  <div
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 2,
                      background: CHART_COLORS[i % CHART_COLORS.length],
                    }}
                  />
                  <span style={{ fontSize: 12, color: "#6b7280" }}>{name}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="kpi-grid-4">
            {(() => {
              const diasComProducao = new Set(
                filteredColheitas.map((c) => c.data.split("T")[0]),
              ).size;
              return [
                {
                  label: "Produção do mês (quantidade)",
                  value: fmtNum(producaoMesQtd, 0),
                  sub: "Referência: Todos os meses",
                },
                {
                  label: "Produção do mês (valor)",
                  value: fmtCurrency(producaoMesValor),
                  sub: "Referência: Todos os meses",
                },
                {
                  label: "Valor médio por caixa",
                  value: fmtCurrency(valorMedioCaixaMes),
                  sub: "",
                },
                {
                  label: "Média diária (só dias com lançamento)",
                  value:
                    diasComProducao > 0
                      ? fmtNum(qtdTotalCaixas / diasComProducao, 0)
                      : "0",
                  sub: `${fmtNum(qtdTotalCaixas, 0)} caixas ÷ ${diasComProducao} dia(s) com produção registrada · referência: Todos os meses`,
                },
              ].map((kpi, i) => (
                <div
                  key={i}
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 18px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", marginBottom: 6 }}
                  >
                    {kpi.label}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: NAVY }}>
                    {kpi.value}
                  </div>
                  {kpi.sub && (
                    <div
                      style={{ fontSize: 11, color: "#9ca3af", marginTop: 6 }}
                    >
                      {kpi.sub}
                    </div>
                  )}
                </div>
              ));
            })()}
          </div>

          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: 20,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 16,
              }}
            >
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: NAVY,
                  margin: 0,
                }}
              >
                Resumo das roças
              </h3>
              <button
                onClick={() => setActiveTab("rocas")}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: 12,
                  color: BLUE,
                  cursor: "pointer",
                  fontWeight: 500,
                }}
              >
                Ver cadastro de roças
              </button>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  {[
                    "Código",
                    "Roça",
                    "Produtor",
                    "Lançamentos",
                    "Quantidade",
                    "Valor",
                    "Último lançamento",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "10px 14px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#6b7280",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resumoRocas.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        textAlign: "center",
                        padding: "24px 0",
                        color: "#9ca3af",
                      }}
                    >
                      Nenhuma roça cadastrada
                    </td>
                  </tr>
                )}
                {resumoRocas.map((r, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td
                      style={{
                        padding: "12px 14px",
                        fontSize: 13,
                        color: "#374151",
                      }}
                    >
                      {r.codigo}
                    </td>
                    <td
                      style={{
                        padding: "12px 14px",
                        fontWeight: 600,
                        color: BLUE,
                        fontSize: 13,
                      }}
                    >
                      {r.nome}
                    </td>
                    <td
                      style={{
                        padding: "12px 14px",
                        fontSize: 13,
                        color: "#374151",
                      }}
                    >
                      {r.produtor}
                    </td>
                    <td
                      style={{
                        padding: "12px 14px",
                        fontSize: 13,
                        color: "#374151",
                      }}
                    >
                      {r.lancamentos}
                    </td>
                    <td
                      style={{
                        padding: "12px 14px",
                        fontSize: 13,
                        color: "#374151",
                      }}
                    >
                      {fmtNum(r.quantidade, 0)}
                    </td>
                    <td
                      style={{
                        padding: "12px 14px",
                        fontSize: 13,
                        color: "#374151",
                      }}
                    >
                      {fmtCurrency(r.valor)}
                    </td>
                    <td
                      style={{
                        padding: "12px 14px",
                        fontSize: 13,
                        color: "#374151",
                      }}
                    >
                      {fmtDate(r.ultimoLancamento)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "produtores" && (
        <div>
          <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
            <div style={{ flex: 1, position: "relative" }}>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                style={{
                  fontSize: 16,
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#9ca3af",
                  pointerEvents: "none",
                }}
              />
              <input
                value={searchProdutor}
                onChange={(e) => setSearchProdutor(e.target.value)}
                placeholder="Buscar por nome, código ou CPF/CNPJ..."
                style={{
                  width: "100%",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "10px 14px 10px 36px",
                  fontSize: 14,
                  color: NAVY,
                  outline: "none",
                  boxSizing: "border-box",
                  background: "#fff",
                }}
              />
            </div>
            <button
              onClick={openCreateProdutor}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: BLUE,
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "10px 20px",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faPlus} style={{ fontSize: 16 }} /> Novo
              Produtor
            </button>
          </div>
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              overflow: "hidden",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr
                  style={{
                    background: "#fff",
                    borderBottom: "1px solid #e5e7eb",
                  }}
                >
                  {[
                    "Código",
                    "Nome / Razão social",
                    "CPF/CNPJ",
                    "Telefone",
                    "Endereço",
                    "Ações",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "14px 16px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 600,
                        color: BLUE,
                        borderBottom: "2px solid #e5e7eb",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredProdutores.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      style={{
                        padding: "48px 0",
                        textAlign: "center",
                        color: "#9ca3af",
                      }}
                    >
                      Nenhum produtor encontrado
                    </td>
                  </tr>
                ) : (
                  filteredProdutores.map((p) => (
                    <tr
                      key={p.id}
                      style={{ borderBottom: "1px solid #f3f4f6" }}
                    >
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                        }}
                      >
                        {p.codigo ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: BLUE,
                          fontWeight: 500,
                          textTransform: "uppercase",
                        }}
                      >
                        {p.nome}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {(p.tipo === "JURIDICA" ? p.cnpj : p.cpf) ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {p.telefone ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                          maxWidth: 180,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {p.endereco ?? "—"}
                      </td>
                      <td style={{ padding: "14px 16px" }}>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onClick={() => openEditProdutor(p)}
                            style={{
                              background: "#e0f2fe",
                              color: "#0369a1",
                              border: "none",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              display: "flex",
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faPenToSquare}
                              style={{ fontSize: 14 }}
                            />
                          </button>
                          <button
                            onClick={() => setDeleteProdutorTarget(p)}
                            style={{
                              background: "#fee2e2",
                              color: PINK,
                              border: "none",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              display: "flex",
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faTrash}
                              style={{ fontSize: 14 }}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "rocas" && (
        <div>
          <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
            <div style={{ flex: 1, position: "relative" }}>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                style={{
                  fontSize: 16,
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#9ca3af",
                  pointerEvents: "none",
                }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, localização ou produtor..."
                style={{
                  width: "100%",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "10px 14px 10px 36px",
                  fontSize: 14,
                  color: NAVY,
                  outline: "none",
                  boxSizing: "border-box",
                  background: "#fff",
                }}
              />
            </div>
            <button
              onClick={openCreate}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: BLUE,
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "10px 20px",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faPlus} style={{ fontSize: 16 }} /> Nova
              Roça
            </button>
          </div>
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              overflow: "hidden",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr
                  style={{
                    background: "#fff",
                    borderBottom: "2px solid #e5e7eb",
                  }}
                >
                  {[
                    "Código",
                    "Nome",
                    "Localização",
                    "Produtor",
                    "Qtd. colhida",
                    "Colhida/pé",
                    "Ações",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "14px 16px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 600,
                        color: BLUE,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRocas.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        padding: "48px 0",
                        textAlign: "center",
                        color: "#9ca3af",
                      }}
                    >
                      Nenhuma roça encontrada
                    </td>
                  </tr>
                ) : (
                  filteredRocas.map((r) => {
                    const qtdColhida = colheitas
                      .filter((c) => c.rocaId === r.id)
                      .reduce((s, c) => s + c.quantidadeTotal, 0);
                    const colhidaPe =
                      r.mudasPlantadas && r.mudasPlantadas > 0
                        ? qtdColhida / r.mudasPlantadas
                        : 0;
                    return (
                      <tr
                        key={r.id}
                        style={{ borderBottom: "1px solid #f3f4f6" }}
                      >
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                          }}
                        >
                          {r.codigo ?? "—"}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                          }}
                        >
                          {r.nome}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                          }}
                        >
                          {r.localizacao ?? "—"}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: BLUE,
                            fontWeight: 600,
                          }}
                        >
                          {r.produtor
                            ? `${r.produtor.codigo ?? ""} – ${r.produtor.nome}`
                            : "—"}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: GREEN,
                            fontWeight: 600,
                          }}
                        >
                          {fmtNum(qtdColhida, 0)}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                          }}
                        >
                          {colhidaPe > 0 ? fmtNum(colhidaPe, 2) : "—"}
                        </td>
                        <td style={{ padding: "14px 16px" }}>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              onClick={() => openEdit(r)}
                              style={{
                                background: "#e0f2fe",
                                color: "#0369a1",
                                border: "none",
                                borderRadius: 6,
                                padding: "6px 8px",
                                cursor: "pointer",
                                display: "flex",
                              }}
                            >
                              <FontAwesomeIcon
                                icon={faPenToSquare}
                                style={{ fontSize: 14 }}
                              />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(r)}
                              style={{
                                background: "#fee2e2",
                                color: PINK,
                                border: "none",
                                borderRadius: 6,
                                padding: "6px 8px",
                                cursor: "pointer",
                                display: "flex",
                              }}
                            >
                              <FontAwesomeIcon
                                icon={faTrash}
                                style={{ fontSize: 14 }}
                              />
                            </button>
                            <button
                              onClick={() => setSelected(r)}
                              style={{
                                background: "#f3f4f6",
                                color: "#374151",
                                border: "none",
                                borderRadius: 6,
                                padding: "6px 8px",
                                cursor: "pointer",
                                display: "flex",
                              }}
                            >
                              <FontAwesomeIcon
                                icon={faChevronRight}
                                style={{ fontSize: 14 }}
                              />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "meeiros" && (
        <div>
          <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
            <div style={{ flex: 1, position: "relative" }}>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                style={{
                  fontSize: 16,
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#9ca3af",
                  pointerEvents: "none",
                }}
              />
              <input
                value={searchMeeiro}
                onChange={(e) => setSearchMeeiro(e.target.value)}
                placeholder="Buscar por nome, código ou CPF..."
                style={{
                  width: "100%",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "10px 14px 10px 36px",
                  fontSize: 14,
                  color: NAVY,
                  outline: "none",
                  boxSizing: "border-box",
                  background: "#fff",
                }}
              />
            </div>
            <button
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "#fff",
                color: "#374151",
                border: "1.5px solid #e5e7eb",
                borderRadius: 8,
                padding: "10px 16px",
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faFilter} style={{ fontSize: 14 }} />{" "}
              Filtros
            </button>
            <button
              onClick={openCreateMeeiro}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: BLUE,
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "10px 20px",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faPlus} style={{ fontSize: 16 }} /> Novo
              Meeiro
            </button>
          </div>
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              overflow: "hidden",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr
                  style={{
                    background: "#fff",
                    borderBottom: "2px solid #e5e7eb",
                  }}
                >
                  {[
                    "Código",
                    "Nome",
                    "Nome fantasia",
                    "CPF",
                    "Telefone",
                    "% padrão",
                    "Ações",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "14px 16px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 600,
                        color: BLUE,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredMeeiros.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        padding: "48px 0",
                        textAlign: "center",
                        color: "#9ca3af",
                      }}
                    >
                      Nenhum meeiro cadastrado
                    </td>
                  </tr>
                ) : (
                  filteredMeeiros.map((m) => (
                    <tr
                      key={m.id}
                      style={{ borderBottom: "1px solid #f3f4f6" }}
                    >
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                        }}
                      >
                        {m.codigo ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: BLUE,
                          fontWeight: 600,
                          textTransform: "uppercase",
                        }}
                      >
                        {m.nome}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {m.nomeFantasia ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {m.cpf ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {m.telefone ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: NAVY,
                          fontWeight: 600,
                        }}
                      >
                        {m.percentual}%
                      </td>
                      <td style={{ padding: "14px 16px" }}>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onClick={() => openEditMeeiro(m)}
                            style={{
                              background: "#e0f2fe",
                              color: "#0369a1",
                              border: "none",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              display: "flex",
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faPenToSquare}
                              style={{ fontSize: 14 }}
                            />
                          </button>
                          <button
                            onClick={() => setDeleteMeeiroTarget(m)}
                            style={{
                              background: "#fee2e2",
                              color: PINK,
                              border: "none",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              display: "flex",
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faTrash}
                              style={{ fontSize: 14 }}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "produtos" && (
        <div>
          <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
            <div style={{ flex: 1, position: "relative" }}>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                style={{
                  fontSize: 16,
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#9ca3af",
                  pointerEvents: "none",
                }}
              />
              <input
                value={searchProduto}
                onChange={(e) => setSearchProduto(e.target.value)}
                placeholder="Buscar produto..."
                style={{
                  width: "100%",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "10px 14px 10px 36px",
                  fontSize: 14,
                  color: NAVY,
                  outline: "none",
                  boxSizing: "border-box",
                  background: "#fff",
                }}
              />
            </div>
            <button
              onClick={openCreateProduto}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: BLUE,
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "10px 20px",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faPlus} style={{ fontSize: 16 }} /> Novo
              Produto
            </button>
          </div>
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
            }}
          >
            <div
              style={{
                padding: "18px 20px",
                borderBottom: "1px solid #f3f4f6",
              }}
            >
              <h3
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  color: NAVY,
                  margin: 0,
                }}
              >
                Catálogo de produtos
              </h3>
              <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>
                Produtos disponíveis para lançamento de produção. Use
                &quot;Fazer lançamento&quot; para registrar uma colheita.
              </p>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr
                  style={{
                    background: "#fff",
                    borderBottom: "1px solid #e5e7eb",
                  }}
                >
                  {[
                    "Nome",
                    "Código/SKU",
                    "Unidade",
                    "Valor unit.",
                    "Estoque",
                    "Ações",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "14px 16px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 600,
                        color: BLUE,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredProdutos.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      style={{
                        padding: "48px 0",
                        textAlign: "center",
                        color: "#9ca3af",
                      }}
                    >
                      Nenhum produto cadastrado
                    </td>
                  </tr>
                ) : (
                  filteredProdutos.map((p) => (
                    <tr
                      key={p.id}
                      style={{ borderBottom: "1px solid #f3f4f6" }}
                    >
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: BLUE,
                          fontWeight: 600,
                          textTransform: "uppercase",
                        }}
                      >
                        {p.nome}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {p.sku ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {p.unidade}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: NAVY,
                          fontWeight: 600,
                        }}
                      >
                        {fmtCurrency(p.preco)}
                      </td>
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13,
                          color: "#374151",
                        }}
                      >
                        {fmtNum(p.estoqueMinimo, 0)}
                      </td>
                      <td style={{ padding: "14px 16px" }}>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onClick={() => {
                              setActiveTab("lancamentos");
                              openCreateLanc(p.id);
                            }}
                            style={{
                              background: BLUE,
                              color: "#fff",
                              border: "none",
                              borderRadius: 6,
                              padding: "6px 12px",
                              cursor: "pointer",
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                          >
                            Fazer lançamento
                          </button>
                          <button
                            onClick={() => openEditProduto(p)}
                            style={{
                              background: "#e0f2fe",
                              color: "#0369a1",
                              border: "none",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              display: "flex",
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faPenToSquare}
                              style={{ fontSize: 14 }}
                            />
                          </button>
                          <button
                            onClick={() => setDeleteProdutoTarget(p)}
                            style={{
                              background: "#fee2e2",
                              color: PINK,
                              border: "none",
                              borderRadius: 6,
                              padding: "6px 8px",
                              cursor: "pointer",
                              display: "flex",
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faTrash}
                              style={{ fontSize: 14 }}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "lancamentos" && (
        <div className={`lanc-aba app-${abaApp}`}>
          <FilaOffline />
          <LancamentosApp
            colheitas={colheitas}
            usuarioId={usuarioId}
            usuarioNome={usuarioNome}
            aba={abaApp}
            setAba={setAbaApp}
            onLancar={() => openCreateLanc()}
            onRelatorioPessoa={() => setShowRelLanc(true)}
            onNotas={() => setActiveTab("notas")}
          />
          {showRelLanc && (
            <RelatorioLancamentos
              colheitas={colheitas}
              produtores={produtoresState.map((p) => ({ id: p.id, nome: p.nome, codigo: p.codigo, telefone: p.telefone }))}
              meeiros={parceirosState.map((m) => ({ id: m.id, nome: m.nome, codigo: m.codigo, telefone: m.telefone, produtorNome: m.produtorNome }))}
              onClose={() => setShowRelLanc(false)}
            />
          )}
          <div className="lanc-meus">
            <MeusLancamentos colheitas={colheitas} usuarioId={usuarioId} usuarioNome={usuarioNome} />
          </div>
          <div
            className="lanc-toolbar"
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: "14px 16px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              marginBottom: 16,
              display: "flex",
              gap: 10,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              className="lanc-tb-filtros"
              onClick={() => setShowLancFiltros((v) => !v)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: showLancFiltros || lancFiltrosAtivos > 0 ? "#eff6ff" : "#fff",
                color: showLancFiltros || lancFiltrosAtivos > 0 ? NAVY : "#374151",
                border: `1.5px solid ${showLancFiltros || lancFiltrosAtivos > 0 ? NAVY : "#e5e7eb"}`,
                borderRadius: 8,
                padding: "8px 14px",
                fontSize: 13,
                fontWeight: lancFiltrosAtivos > 0 ? 700 : 500,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faFilter} style={{ fontSize: 14 }} />{" "}
              Filtros
              {lancFiltrosAtivos > 0 && (
                <span
                  style={{
                    background: NAVY,
                    color: "#fff",
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "1px 7px",
                    marginLeft: 2,
                  }}
                >
                  {lancFiltrosAtivos}
                </span>
              )}
            </button>
            <button
              className="lanc-tb-ordem"
              onClick={() => setLancOrdemAsc((v) => !v)}
              style={{
                background: "#fff",
                color: "#374151",
                border: "1.5px solid #e5e7eb",
                borderRadius: 8,
                padding: "8px 14px",
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              {lancOrdemAsc ? "Mais antigos" : "Mais recentes"}
              <span className="so-desktop">&nbsp;primeiro</span>
            </button>
            <div className="lanc-tb-busca" style={{ flex: 1, position: "relative", minWidth: 200 }}>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                style={{
                  fontSize: 14,
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#9ca3af",
                  pointerEvents: "none",
                }}
              />
              <input
                value={searchLanc}
                onChange={(e) => setSearchLanc(e.target.value)}
                placeholder="Buscar por roça, meeiro ou produto..."
                style={{
                  width: "100%",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 12px 8px 32px",
                  fontSize: 13,
                  color: NAVY,
                  outline: "none",
                  boxSizing: "border-box",
                  background: "#fff",
                }}
              />
            </div>
            <button
              className="lanc-tb-rel"
              onClick={() => setActiveTab("notas")}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "#fff",
                color: "#374151",
                border: "1.5px solid #e5e7eb",
                borderRadius: 8,
                padding: "8px 14px",
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faFileLines} style={{ fontSize: 14 }} />{" "}
              Relatórios<span className="so-desktop">de lançamento</span>
            </button>
            <button
              className="lanc-tb-whats"
              onClick={() => setShowRelLanc(true)}
              title="Enviar relatório de lançamentos do produtor ou do meeiro pelo WhatsApp (imagem)"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "#fff",
                color: "#15803d",
                border: "1.5px solid #86efac",
                borderRadius: 8,
                padding: "8px 14px",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: 15, color: "#25d366" }} />
              Enviar relatório
            </button>
            <button
              className="lanc-tb-sync"
              onClick={async () => {
                const r = await fetch("/api/estoque/sync-lancamentos", {
                  method: "POST",
                });
                const d = await r.json();
                toast.success(
                  "Estoque sincronizado",
                  d.sincronizados > 0
                    ? `${d.sincronizados} lançamento(s) entraram no estoque`
                    : "Nenhum lançamento pendente — o estoque já estava em dia",
                );
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "#fff",
                color: TEAL,
                border: `1.5px solid ${TEAL}`,
                borderRadius: 8,
                padding: "8px 14px",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              ↻ Sincronizar estoque
            </button>
            <button
              className="lanc-tb-novo"
              onClick={() => openCreateLanc()}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: NAVY,
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "8px 16px",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <FontAwesomeIcon icon={faPlus} style={{ fontSize: 14 }} /> Novo
              Lançamento
            </button>
          </div>

          {showLancFiltros && (
            <div
              className="lanc-filtros"
              style={{
                background: "#fff",
                borderRadius: 12,
                padding: "16px 18px",
                boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                marginBottom: 16,
                border: `1px solid ${NAVY}22`,
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: 12,
                }}
              >
                <div>
                  <label style={filtroLbl}>Data de</label>
                  <input
                    type="date"
                    value={lancFiltroDe}
                    onChange={(e) => setLancFiltroDe(e.target.value)}
                    style={filtroInp}
                  />
                </div>
                <div>
                  <label style={filtroLbl}>Data até</label>
                  <input
                    type="date"
                    value={lancFiltroAte}
                    onChange={(e) => setLancFiltroAte(e.target.value)}
                    style={filtroInp}
                  />
                </div>
                <div>
                  <label style={filtroLbl}>Produtor</label>
                  <select
                    value={lancFiltroProdutor}
                    onChange={(e) => {
                      setLancFiltroProdutor(e.target.value);
                      // Troca de produtor pode invalidar o meeiro escolhido.
                      setLancFiltroMeeiro("");
                    }}
                    style={filtroInp}
                  >
                    <option value="">Todos</option>
                    {produtoresState.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.codigo ? `${p.codigo} — ` : ""}
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={filtroLbl}>Meeiro</label>
                  <select
                    value={lancFiltroMeeiro}
                    onChange={(e) => setLancFiltroMeeiro(e.target.value)}
                    style={filtroInp}
                  >
                    <option value="">Todos</option>
                    {meeirosParaFiltro.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.codigo ? `${p.codigo} — ` : ""}
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={filtroLbl}>Produto</label>
                  <select
                    value={lancFiltroProduto}
                    onChange={(e) => setLancFiltroProduto(e.target.value)}
                    style={filtroInp}
                  >
                    <option value="">Todos</option>
                    {produtosState.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {lancFiltrosAtivos > 0 && (
                <div style={{ marginTop: 12, textAlign: "right" }}>
                  <button
                    onClick={limparLancFiltros}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      background: "#fff",
                      color: PINK,
                      border: `1.5px solid ${PINK}`,
                      borderRadius: 8,
                      padding: "7px 14px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <FontAwesomeIcon icon={faXmark} style={{ fontSize: 13 }} />{" "}
                    Limpar filtros
                  </button>
                </div>
              )}
            </div>
          )}

          {(() => {
            const valorBruto = filteredLanc.reduce(
              (s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco,
              0,
            );
            const produtorIdsInView = new Set(
              filteredLanc.map((c) => c.produtorId).filter(Boolean),
            );
            const totalDeducoes = custosState
              .filter(
                (k) => !k.produtorId || produtorIdsInView.has(k.produtorId),
              )
              .reduce(
                (s, k) =>
                  s +
                  k.combustivel +
                  k.bandejaEmbalagem +
                  k.valesDinheiro +
                  k.creditos +
                  k.debitosAnteriores,
                0,
              );
            const valorLiquido = valorBruto - totalDeducoes;
            return (
              <div
                className="lanc-resumo"
                style={{
                  background: "#eff6ff",
                  borderRadius: 8,
                  padding: "10px 16px",
                  marginBottom: 16,
                  fontSize: 13,
                  color: NAVY,
                  display: "flex",
                  gap: 24,
                  flexWrap: "wrap",
                }}
              >
                <span>
                  Lançamentos no período: <strong>{filteredLanc.length}</strong>
                </span>
                <span className="lanc-sep">|</span>
                <span>
                  Soma dos produtos (qtde):{" "}
                  <strong>
                    {fmtNum(
                      filteredLanc.reduce((s, c) => s + c.quantidadeTotal, 0),
                      0,
                    )}
                  </strong>
                </span>
                <span className="lanc-sep">|</span>
                <span>
                  Valor bruto: <strong>{fmtCurrency(valorBruto)}</strong>
                </span>
                {totalDeducoes > 0 && (
                  <>
                    <span className="lanc-sep">|</span>
                    <span style={{ color: PINK }}>
                      Deduções: <strong>- {fmtCurrency(totalDeducoes)}</strong>
                    </span>
                    <span className="lanc-sep">|</span>
                    <span style={{ color: GREEN }}>
                      Valor líquido:{" "}
                      <strong>{fmtCurrency(valorLiquido)}</strong>
                    </span>
                  </>
                )}
              </div>
            );
          })()}

          <div
            className="lanc-tabela"
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              overflow: "hidden",
            }}
          >
            <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr
                  style={{
                    background: "#fff",
                    borderBottom: "1px solid #e5e7eb",
                  }}
                >
                  <th style={{ padding: "14px 16px", textAlign: "left" }}>
                    <input type="checkbox" />
                  </th>
                  {[
                    "Data",
                    "Produtor",
                    "Produtos",
                    "Qtde",
                    "Valor Unit.",
                    "Meeiro",
                    "%",
                    "Valor do meeiro",
                    "Valor total",
                    "Ações",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "14px 16px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#6b7280",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredLanc.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      style={{
                        padding: "48px 0",
                        textAlign: "center",
                        color: "#9ca3af",
                      }}
                    >
                      Nenhum lançamento
                    </td>
                  </tr>
                ) : (
                  filteredLanc.slice((Math.min(lancPage, Math.max(1, Math.ceil(filteredLanc.length / 10))) - 1) * 10, Math.min(lancPage, Math.max(1, Math.ceil(filteredLanc.length / 10))) * 10).map((c) => {
                    const valorMeeiro =
                      arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100)) * c.preco;
                    const valorTotal = (c.quantidadeTotal - c.descarte) * c.preco;
                    // Lançamento zerado (sem valor) fica em vermelho.
                    const zerado = valorTotal === 0;
                    return (
                      <tr
                        key={c.id}
                        title={zerado ? "Lançamento zerado: sem valor" : undefined}
                        style={{
                          borderBottom: "1px solid #f3f4f6",
                          background: zerado ? "#fef2f2" : undefined,
                          boxShadow: zerado ? "inset 3px 0 0 #dc2626" : undefined,
                        }}
                      >
                        <td style={{ padding: "14px 16px" }}>
                          <input type="checkbox" />
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                          }}
                        >
                          {fmtDate(c.data)}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: NAVY,
                            fontWeight: 600,
                          }}
                        >
                          {c.produtorNome ?? "—"}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                            textTransform: "uppercase",
                          }}
                        >
                          {c.produtoNome}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                          }}
                        >
                          {fmtNum(c.quantidadeTotal, 0)}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                          }}
                        >
                          {zerado ? (
                            <span style={{ color: "#b91c1c", fontWeight: 700 }}>{fmtCurrency(c.preco)}</span>
                          ) : (
                            fmtCurrency(c.preco)
                          )}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                            textTransform: "uppercase",
                          }}
                        >
                          {c.parceiroNome ?? "—"}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: "#374151",
                          }}
                        >
                          {c.percParceiro}%
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: NAVY,
                            fontWeight: 600,
                          }}
                        >
                          {fmtCurrency(valorMeeiro)}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            fontSize: 13,
                            color: zerado ? "#b91c1c" : GREEN,
                            fontWeight: zerado ? 800 : 600,
                          }}
                        >
                          {fmtCurrency(valorTotal)}
                        </td>
                        <td
                          style={{ padding: "14px 16px", position: "relative" }}
                        >
                          <button
                            onClick={(e) => {
                              const rect = (
                                e.currentTarget as HTMLElement
                              ).getBoundingClientRect();
                              setLancMenuPos({
                                top:
                                  rect.bottom + 4 + 100 > window.innerHeight
                                    ? rect.top - 100
                                    : rect.bottom + 4,
                                right: window.innerWidth - rect.right,
                              });
                              setLancMenuId(lancMenuId === c.id ? null : c.id);
                            }}
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              color: "#6b7280",
                              padding: 4,
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faEllipsisH}
                              style={{ fontSize: 16 }}
                            />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          </div>

          {/* Celular: cada lançamento vira um cartão (a tabela fica escondida) */}
          <div className="lanc-cards">
            {filteredLanc.length === 0 ? (
              <div style={{ background: "#fff", borderRadius: 12, padding: "32px 0", textAlign: "center", color: "#9ca3af", fontSize: 13 }}>
                Nenhum lançamento
              </div>
            ) : (
              filteredLanc
                .slice(
                  (Math.min(lancPage, Math.max(1, Math.ceil(filteredLanc.length / 10))) - 1) * 10,
                  Math.min(lancPage, Math.max(1, Math.ceil(filteredLanc.length / 10))) * 10,
                )
                .map((c) => {
                  const liquido = c.quantidadeTotal - c.descarte;
                  const valorMeeiro = arredondarCaixas(liquido * (c.percParceiro / 100)) * c.preco;
                  const valorTotal = liquido * c.preco;
                  const zerado = valorTotal === 0;
                  return (
                    <div
                      key={c.id}
                      style={{
                        background: zerado ? "#fef2f2" : "#fff",
                        border: zerado ? "1px solid #fecaca" : "1px solid transparent",
                        borderRadius: 12,
                        padding: "10px 12px",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                        marginBottom: 8,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 12, color: "#6b7280", flexShrink: 0 }}>{fmtDate(c.data)}</span>
                        <span style={{ fontSize: 14, fontWeight: 700, color: NAVY, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {c.produtorNome ?? "—"}
                        </span>
                        <button
                          aria-label="Ações do lançamento"
                          onClick={(e) => {
                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            setLancMenuPos({
                              top: rect.bottom + 4 + 100 > window.innerHeight ? rect.top - 100 : rect.bottom + 4,
                              right: window.innerWidth - rect.right,
                            });
                            setLancMenuId(lancMenuId === c.id ? null : c.id);
                          }}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "#6b7280", padding: "2px 6px", flexShrink: 0 }}
                        >
                          <FontAwesomeIcon icon={faEllipsisH} style={{ fontSize: 16 }} />
                        </button>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                        <span style={{ fontSize: 13, color: "#374151", minWidth: 0 }}>
                          <span style={{ textTransform: "uppercase" }}>{c.produtoNome}</span> · {fmtNum(c.quantidadeTotal, 0)} × {fmtCurrency(c.preco)}
                        </span>
                        <strong style={{ fontSize: 14, color: zerado ? "#b91c1c" : GREEN, flexShrink: 0 }}>{fmtCurrency(valorTotal)}</strong>
                      </div>
                      {c.parceiroNome && (
                        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                          Meeiro: <span style={{ textTransform: "uppercase" }}>{c.parceiroNome}</span> ({c.percParceiro}%) · {fmtCurrency(valorMeeiro)}
                        </div>
                      )}
                    </div>
                  );
                })
            )}
          </div>

          {/* Paginação */}
          {filteredLanc.length > 10 && (() => {
            const totalPages = Math.ceil(filteredLanc.length / 10)
            const safePage = Math.min(lancPage, totalPages)
            const pages: number[] = []
            const delta = 2
            for (let i = Math.max(1, safePage - delta); i <= Math.min(totalPages, safePage + delta); i++) pages.push(i)
            return (
              <div className="lanc-paginacao" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '16px 0', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setLancPage(p => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #e5e7eb', background: safePage === 1 ? '#f9fafb' : 'white', color: safePage === 1 ? '#9ca3af' : NAVY, fontSize: 13, fontWeight: 600, cursor: safePage === 1 ? 'default' : 'pointer', fontFamily: 'inherit' }}
                >
                  ← Anterior
                </button>
                {pages[0] > 1 && (
                  <>
                    <button onClick={() => setLancPage(1)} style={{ width: 36, height: 36, borderRadius: 8, border: '1px solid #e5e7eb', background: 'white', color: NAVY, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>1</button>
                    {pages[0] > 2 && <span style={{ color: '#9ca3af', fontSize: 13 }}>…</span>}
                  </>
                )}
                {pages.map(pg => (
                  <button
                    key={pg}
                    onClick={() => setLancPage(pg)}
                    style={{ width: 36, height: 36, borderRadius: 8, border: 'none', background: pg === safePage ? NAVY : '#f3f4f6', color: pg === safePage ? 'white' : '#374151', fontWeight: pg === safePage ? 700 : 400, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    {pg}
                  </button>
                ))}
                {pages[pages.length - 1] < totalPages && (
                  <>
                    {pages[pages.length - 1] < totalPages - 1 && <span style={{ color: '#9ca3af', fontSize: 13 }}>…</span>}
                    <button onClick={() => setLancPage(totalPages)} style={{ width: 36, height: 36, borderRadius: 8, border: '1px solid #e5e7eb', background: 'white', color: NAVY, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{totalPages}</button>
                  </>
                )}
                <button
                  onClick={() => setLancPage(p => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                  style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #e5e7eb', background: safePage === totalPages ? '#f9fafb' : 'white', color: safePage === totalPages ? '#9ca3af' : NAVY, fontSize: 13, fontWeight: 600, cursor: safePage === totalPages ? 'default' : 'pointer', fontFamily: 'inherit' }}
                >
                  Próxima →
                </button>
              </div>
            )
          })()}

          {/* Menu flutuante dos 3 pontos */}
          {lancMenuId &&
            (() => {
              const c = colheitas.find((x) => x.id === lancMenuId);
              if (!c) return null;
              return (
                <>
                  <div
                    onClick={() => setLancMenuId(null)}
                    style={{ position: "fixed", inset: 0, zIndex: 39 }}
                  />
                  <div
                    style={{
                      position: "fixed",
                      top: lancMenuPos.top,
                      right: lancMenuPos.right,
                      background: "#fff",
                      borderRadius: 10,
                      boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
                      zIndex: 40,
                      minWidth: 180,
                      overflow: "hidden",
                    }}
                  >
                    <button
                      onClick={() => {
                        setLancViewId(c.id);
                        setLancMenuId(null);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        width: "100%",
                        padding: "11px 16px",
                        border: "none",
                        background: "none",
                        cursor: "pointer",
                        fontSize: 13,
                        color: "#374151",
                        textAlign: "left",
                      }}
                    >
                      <FontAwesomeIcon
                        icon={faClipboardList}
                        style={{ fontSize: 14, color: BLUE }}
                      />{" "}
                      Ver lançamento
                    </button>
                    <button
                      onClick={() => {
                        setLancEditId(c.id);
                        setLancEditForm({
                          data: c.data.split("T")[0],
                          produtorId: c.produtorId ?? "",
                          rocaId: c.rocaId ?? "",
                          parceiroId: c.parceiroId ?? "",
                          percParceiro: String(c.percParceiro),
                          produtoId: c.produtoId,
                          quantidade: String(c.quantidadeTotal),
                          preco: String(c.preco),
                          bandeja: String(c.bandeja),
                          nrDoc: c.nrDoc ?? "",
                          combustivel: "0",
                          observacao: "",
                        });
                        setLancMenuId(null);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        width: "100%",
                        padding: "11px 16px",
                        border: "none",
                        background: "none",
                        cursor: "pointer",
                        fontSize: 13,
                        color: "#374151",
                        textAlign: "left",
                      }}
                    >
                      <FontAwesomeIcon
                        icon={faPenToSquare}
                        style={{ fontSize: 14, color: ORANGE }}
                      />{" "}
                      Editar
                    </button>
                    <button
                      onClick={() => handleDeleteLanc(c.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        width: "100%",
                        padding: "11px 16px",
                        border: "none",
                        background: "none",
                        cursor: "pointer",
                        fontSize: 13,
                        color: PINK,
                        textAlign: "left",
                        borderTop: "1px solid #f3f4f6",
                      }}
                    >
                      <FontAwesomeIcon
                        icon={faTrash}
                        style={{ fontSize: 14 }}
                      />{" "}
                      Excluir
                    </button>
                  </div>
                </>
              );
            })()}

          {/* Modal VER lançamento */}
          {lancViewId &&
            (() => {
              const c = colheitas.find((x) => x.id === lancViewId);
              if (!c) return null;
              const valorBruto = (c.quantidadeTotal - c.descarte) * c.preco;
              const custo = custosState.find(
                (k) =>
                  k.produtorId === c.produtorId &&
                  k.data.split("T")[0] === c.data.split("T")[0],
              );
              const embaDeducao = custo?.bandejaEmbalagem ?? 0;
              const outrasDeducoes = custo
                ? custo.combustivel +
                  custo.valesDinheiro +
                  custo.creditos +
                  custo.debitosAnteriores
                : 0;
              const totalDeducoes = embaDeducao + outrasDeducoes;
              const valorLiquidoTotal = valorBruto - totalDeducoes;
              const parteMeeiro = valorLiquidoTotal * (c.percParceiro / 100);
              const parteProdutor =
                valorLiquidoTotal * ((100 - c.percParceiro) / 100);
              return (
                <>
                  <div
                    onClick={() => setLancViewId(null)}
                    style={{
                      position: "fixed",
                      inset: 0,
                      background: "rgba(0,0,0,0.35)",
                      zIndex: 40,
                    }}
                  />
                  <div
                    style={{
                      position: "fixed",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      paddingLeft: "var(--sidebar-w, 248px)",
                      zIndex: 50,
                      pointerEvents: "none",
                    }}
                  >
                    <div
                      style={{
                        width: 480,
                        background: "#fff",
                        borderRadius: 16,
                        padding: "28px 32px",
                        boxShadow: "0 8px 40px rgba(0,0,0,0.18)",
                        pointerEvents: "auto",
                        maxHeight: "90vh",
                        overflowY: "auto",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 20,
                        }}
                      >
                        <h2
                          style={{
                            fontSize: 18,
                            fontWeight: 700,
                            color: NAVY,
                            margin: 0,
                          }}
                        >
                          Detalhes do Lançamento
                        </h2>
                        <button
                          onClick={() => setLancViewId(null)}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            color: "#9ca3af",
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faXmark}
                            style={{ fontSize: 18 }}
                          />
                        </button>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 10,
                          fontSize: 13,
                        }}
                      >
                        {[
                          ["Data", fmtDate(c.data)],
                          ["Roça", c.rocaNome ?? "—"],
                          ["Produto", c.produtoNome],
                          ["Meeiro", c.parceiroNome ?? "—"],
                          ["Produtor", c.produtorNome ?? "—"],
                          ["Qtde", fmtNum(c.quantidadeTotal, 0)],
                          ["Preço un.", fmtCurrency(c.preco)],
                          ["Valor bruto (100%)", fmtCurrency(valorBruto)],
                        ].map(([label, val]) => (
                          <div
                            key={label}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              padding: "8px 0",
                              borderBottom: "1px solid #f3f4f6",
                            }}
                          >
                            <span style={{ color: "#6b7280", fontWeight: 500 }}>
                              {label}
                            </span>
                            <span style={{ color: NAVY, fontWeight: 600 }}>
                              {val}
                            </span>
                          </div>
                        ))}

                        <div
                          style={{
                            marginTop: 4,
                            fontWeight: 700,
                            color: NAVY,
                            fontSize: 13,
                          }}
                        >
                          Insumos deduzidos do total
                        </div>
                        {embaDeducao > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              padding: "6px 0",
                              borderBottom: "1px solid #f3f4f6",
                            }}
                          >
                            <span style={{ color: "#6b7280" }}>
                              Bandeja/Embalagens
                            </span>
                            <span style={{ color: ORANGE }}>
                              - {fmtCurrency(embaDeducao)}
                            </span>
                          </div>
                        )}
                        {custo && custo.combustivel > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              padding: "6px 0",
                              borderBottom: "1px solid #f3f4f6",
                            }}
                          >
                            <span style={{ color: "#6b7280" }}>
                              Combustível
                            </span>
                            <span style={{ color: ORANGE }}>
                              - {fmtCurrency(custo.combustivel)}
                            </span>
                          </div>
                        )}
                        {custo && custo.valesDinheiro > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              padding: "6px 0",
                              borderBottom: "1px solid #f3f4f6",
                            }}
                          >
                            <span style={{ color: "#6b7280" }}>
                              Vales Dinheiro
                            </span>
                            <span style={{ color: PINK }}>
                              - {fmtCurrency(custo.valesDinheiro)}
                            </span>
                          </div>
                        )}
                        {custo && custo.creditos > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              padding: "6px 0",
                              borderBottom: "1px solid #f3f4f6",
                            }}
                          >
                            <span style={{ color: "#6b7280" }}>
                              Créditos Coleta/Film.
                            </span>
                            <span style={{ color: PINK }}>
                              - {fmtCurrency(custo.creditos)}
                            </span>
                          </div>
                        )}
                        {custo && custo.debitosAnteriores > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              padding: "6px 0",
                              borderBottom: "1px solid #f3f4f6",
                            }}
                          >
                            <span style={{ color: "#6b7280" }}>
                              Débitos Anteriores
                            </span>
                            <span style={{ color: PINK }}>
                              - {fmtCurrency(custo.debitosAnteriores)}
                            </span>
                          </div>
                        )}

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            padding: "8px 0",
                            borderTop: "2px solid #e5e7eb",
                            marginTop: 2,
                          }}
                        >
                          <span style={{ fontWeight: 700, color: NAVY }}>
                            Valor líquido total
                          </span>
                          <span style={{ fontWeight: 700, color: NAVY }}>
                            {fmtCurrency(valorLiquidoTotal)}
                          </span>
                        </div>

                        <div
                          style={{
                            marginTop: 4,
                            fontWeight: 700,
                            color: NAVY,
                            fontSize: 13,
                          }}
                        >
                          Divisão por participante
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            padding: "6px 0",
                            borderBottom: "1px solid #f3f4f6",
                          }}
                        >
                          <span style={{ color: "#6b7280" }}>
                            Meeiro — {c.parceiroNome ?? "—"} ({c.percParceiro}%)
                          </span>
                          <span style={{ fontWeight: 700, color: "#7c3aed" }}>
                            {fmtCurrency(parteMeeiro)}
                          </span>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            padding: "6px 0",
                            borderBottom: "1px solid #f3f4f6",
                          }}
                        >
                          <span style={{ color: "#6b7280" }}>
                            Produtor — {c.produtorNome ?? "—"} (
                            {100 - c.percParceiro}%)
                          </span>
                          <span style={{ fontWeight: 700, color: GREEN }}>
                            {fmtCurrency(parteProdutor)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}

          {/* Modal EDITAR lançamento */}
          {lancEditId &&
            (() => {
              const c = colheitas.find((x) => x.id === lancEditId);
              if (!c) return null;
              async function salvarEdicao() {
                setSavingLancEdit(true);
                try {
                  const qtd = parseFloat(lancEditForm.quantidade) || 0;
                  const prc = parseFloat(lancEditForm.preco) || 0;
                  const perc = parseFloat(lancEditForm.percParceiro) || 0;
                  const res = await fetch(`/api/colheita/${lancEditId}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      data: lancEditForm.data,
                      produtorId: lancEditForm.produtorId || null,
                      rocaId: lancEditForm.rocaId || null,
                      parceiroId: lancEditForm.parceiroId || null,
                      produtoId: lancEditForm.produtoId || null,
                      quantidadeTotal: qtd,
                      preco: prc,
                      percParceiro: perc,
                      percDono: 100 - perc,
                      bandeja: parseFloat(lancEditForm.bandeja) || 0,
                      nrDoc: lancEditForm.nrDoc || null,
                    }),
                  });
                  if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    // Nota repetida: mostra o motivo e deixa o modal aberto.
                    if (res.status === 409 && err?.error) {
                      toast.error("Nota já lançada", err.error);
                      return;
                    }
                    throw new Error();
                  }
                  const produtor = produtoresState.find(p => p.id === lancEditForm.produtorId);
                  const parceiro = parceirosState.find(p => p.id === lancEditForm.parceiroId);
                  const roca = rocas.find(r => r.id === lancEditForm.rocaId);
                  const produto = produtosState.find(p => p.id === lancEditForm.produtoId);
                  setColheitas((prev) =>
                    prev.map((x) =>
                      x.id === lancEditId
                        ? {
                            ...x,
                            data: lancEditForm.data + "T00:00:00.000Z",
                            produtorId: lancEditForm.produtorId || null,
                            produtorNome: produtor?.nome ?? x.produtorNome,
                            rocaId: lancEditForm.rocaId || null,
                            rocaNome: roca?.nome ?? x.rocaNome,
                            parceiroId: lancEditForm.parceiroId || null,
                            parceiroNome: parceiro?.nome ?? (lancEditForm.parceiroId ? x.parceiroNome : null),
                            percParceiro: perc,
                            produtoId: lancEditForm.produtoId,
                            produtoNome: produto?.nome ?? x.produtoNome,
                            quantidadeTotal: qtd,
                            preco: prc,
                            bandeja: parseFloat(lancEditForm.bandeja) || 0,
                            nrDoc: lancEditForm.nrDoc || null,
                          }
                        : x,
                    ),
                  );
                  toast.success("Lançamento atualizado");
                  setLancEditId(null);
                } catch {
                  toast.error("Erro ao salvar");
                } finally {
                  setSavingLancEdit(false);
                }
              }
              return (
                <>
                  <div
                    onClick={() => setLancEditId(null)}
                    style={{
                      position: "fixed",
                      inset: 0,
                      background: "rgba(0,0,0,0.35)",
                      zIndex: 40,
                    }}
                  />
                  <div
                    style={{
                      position: "fixed",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      paddingLeft: "var(--sidebar-w, 248px)",
                      zIndex: 50,
                      pointerEvents: "none",
                    }}
                  >
                    <div
                      style={{
                        width: 420,
                        background: "#fff",
                        borderRadius: 16,
                        padding: "28px 32px",
                        boxShadow: "0 8px 40px rgba(0,0,0,0.18)",
                        pointerEvents: "auto",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 20,
                        }}
                      >
                        <h2
                          style={{
                            fontSize: 18,
                            fontWeight: 700,
                            color: NAVY,
                            margin: 0,
                          }}
                        >
                          Editar Lançamento
                        </h2>
                        <button
                          onClick={() => setLancEditId(null)}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            color: "#9ca3af",
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faXmark}
                            style={{ fontSize: 18 }}
                          />
                        </button>
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          color: "#6b7280",
                          marginBottom: 16,
                        }}
                      >
                        <strong style={{ color: NAVY }}>{c.produtoNome}</strong>{" "}
                        · {c.rocaNome ?? "—"} · Meeiro: {c.parceiroNome ?? "—"}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 14,
                        }}
                      >
                        {/* Produtor */}
                        <FormField label="Produtor">
                          <SelectBusca
                            style={inputStyle}
                            value={lancEditForm.produtorId}
                            onChange={(v) =>
                              setLancEditForm((f) => ({
                                ...f,
                                produtorId: v,
                                parceiroId: "",
                                rocaId: "",
                              }))
                            }
                            options={produtoresState.map((p) => ({
                              value: p.id,
                              label: `${p.codigo ? `${p.codigo} – ` : ""}${p.nome}`,
                            }))}
                            placeholder="Selecione o produtor"
                          />
                        </FormField>

                        {/* Meeiro + % */}
                        <div className="grid-2">
                          <FormField label="Meeiro">
                            <select
                              style={inputStyle}
                              value={lancEditForm.parceiroId}
                              onChange={(e) => {
                                const par = parceirosState.find(p => p.id === e.target.value);
                                setLancEditForm((f) => ({
                                  ...f,
                                  parceiroId: e.target.value,
                                  percParceiro: par ? String(par.percentual) : f.percParceiro,
                                }));
                              }}
                            >
                              <option value="">— Sem meeiro —</option>
                              {parceirosState
                                .filter(p => !lancEditForm.produtorId || p.produtorId === lancEditForm.produtorId)
                                .map((p) => (
                                  <option key={p.id} value={p.id}>{p.nome}</option>
                                ))}
                            </select>
                          </FormField>
                          <FormField label="% Meeiro">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              style={inputStyle}
                              value={lancEditForm.percParceiro}
                              onChange={(e) =>
                                setLancEditForm((f) => ({ ...f, percParceiro: e.target.value }))
                              }
                            />
                          </FormField>
                        </div>

                        {/* Data + Roça */}
                        <div className="grid-2">
                          <FormField label="Data">
                            <input
                              type="date"
                              style={inputStyle}
                              value={lancEditForm.data}
                              onChange={(e) =>
                                setLancEditForm((f) => ({ ...f, data: e.target.value }))
                              }
                            />
                          </FormField>
                          <FormField label="Roça">
                            <select
                              style={inputStyle}
                              value={lancEditForm.rocaId}
                              onChange={(e) =>
                                setLancEditForm((f) => ({ ...f, rocaId: e.target.value }))
                              }
                            >
                              <option value="">Selecione a roça</option>
                              {rocas
                                .filter(r => !lancEditForm.produtorId || r.produtor?.id === lancEditForm.produtorId)
                                .map((r) => (
                                  <option key={r.id} value={r.id}>{r.nome}</option>
                                ))}
                            </select>
                          </FormField>
                        </div>

                        {/* Produto */}
                        <FormField label="Produto">
                          <select
                            style={inputStyle}
                            value={lancEditForm.produtoId}
                            onChange={(e) =>
                              setLancEditForm((f) => ({ ...f, produtoId: e.target.value }))
                            }
                          >
                            <option value="">Selecione o produto</option>
                            {produtosState.map((p) => (
                              <option key={p.id} value={p.id}>{p.nome}</option>
                            ))}
                          </select>
                        </FormField>

                        {/* Qtde + Preço */}
                        <div className="grid-2">
                          <FormField label="Quantidade">
                            <input
                              type="number"
                              min="0"
                              style={inputStyle}
                              value={lancEditForm.quantidade}
                              onChange={(e) =>
                                setLancEditForm((f) => ({ ...f, quantidade: e.target.value }))
                              }
                            />
                          </FormField>
                          <FormField label="Preço un. (R$)">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              style={inputStyle}
                              value={lancEditForm.preco}
                              onChange={(e) =>
                                setLancEditForm((f) => ({ ...f, preco: e.target.value }))
                              }
                            />
                          </FormField>
                        </div>

                        {/* Embalagem + Nº Doc */}
                        <div className="grid-2">
                          <FormField label="Embalagem (R$)">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              style={inputStyle}
                              value={lancEditForm.bandeja}
                              onChange={(e) =>
                                setLancEditForm((f) => ({ ...f, bandeja: e.target.value }))
                              }
                            />
                          </FormField>
                          <FormField label="Nº Doc.">
                            <input
                              type="text"
                              style={inputStyle}
                              value={lancEditForm.nrDoc}
                              onChange={(e) =>
                                setLancEditForm((f) => ({ ...f, nrDoc: e.target.value }))
                              }
                            />
                          </FormField>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            gap: 10,
                            justifyContent: "flex-end",
                            marginTop: 4,
                          }}
                        >
                          <button
                            onClick={() => setLancEditId(null)}
                            style={{
                              background: "#f3f4f6",
                              border: "none",
                              borderRadius: 8,
                              padding: "9px 18px",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: "pointer",
                              color: "#374151",
                            }}
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={salvarEdicao}
                            disabled={savingLancEdit}
                            style={{
                              background: BLUE,
                              color: "#fff",
                              border: "none",
                              borderRadius: 8,
                              padding: "9px 20px",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: savingLancEdit
                                ? "not-allowed"
                                : "pointer",
                              opacity: savingLancEdit ? 0.7 : 1,
                            }}
                          >
                            {savingLancEdit
                              ? "Salvando..."
                              : "Salvar alterações"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
        </div>
      )}

      {activeTab === "pagamento" &&
        (() => {
          const filtradosAberto = pagamentosMeeiros.filter((p) => p.emAberto);
          const filtradosQuitados = pagamentosMeeiros.filter(
            (p) => !p.emAberto && p.temMovimento,
          );
          const listaStatus =
            pagamentoStatus === "aberto" ? filtradosAberto : filtradosQuitados;
          const lista = listaStatus.filter(
            (p) =>
              p.nome.toLowerCase().includes(searchPagamento.toLowerCase()) &&
              (!pagamentoFiltroProdutor ||
                p.produtorId === pagamentoFiltroProdutor),
          );

          // Meeiros com colheitas que não caíram em NENHUM fechamento de meeiro
          // (mesma regra do "Valor a receber"): pega também dia esquecido no
          // meio de dois fechamentos, não só o que vem depois do último.
          const pendentesMeeiros = parceirosState
            .map((m) => {
              const periodosM = fechamentosMeeiroState
                .filter((f) => f.parceiroId === m.id)
                .map((f) => ({ ini: f.dataInicio.slice(0, 10), fim: f.dataFim.slice(0, 10) }));
              const abertas = colheitas.filter(
                (c) => c.parceiroId === m.id && !fechamentoDoDia(periodosM, c.data.slice(0, 10)),
              );
              const primeiroDia = abertas.map((c) => c.data.slice(0, 10)).sort()[0];
              const bruto = abertas.reduce((s, c) => {
                const caixas = arredondarCaixas(
                  (c.quantidadeTotal - c.descarte) * (c.percParceiro / 100),
                );
                return s + caixas * precoDoMeeiro(c) - caixas * c.bandeja;
              }, 0);
              return {
                meeiro: m,
                abertas,
                bruto,
                desde: primeiroDia ? fmtDate(primeiroDia) : "—",
                item: pagamentosMeeiros.find((p) => p.id === m.id) ?? null,
              };
            })
            // Pendente = tem colheita fora de fechamento de meeiro. Pagamento
            // avulso não quita: vira adiantamento a abater no fechamento.
            .filter(
              (x) =>
                x.abertas.length > 0 &&
                x.item !== null &&
                x.item.emAberto,
            );

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {/* Lançamentos em aberto — sempre visível; vazio diz que está tudo fechado */}
              {(
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    padding: "16px 20px",
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: ORANGE,
                      marginBottom: 12,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span>⚠️</span> Lançamentos em aberto (sem fechamento)
                  </div>
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    {pendentesMeeiros.length === 0 && (
                      <div style={{ fontSize: 13, color: "#6b7280" }}>
                        Nenhum lançamento de meeiro em aberto — todas as colheitas já estão em algum fechamento.
                      </div>
                    )}
                    {pendentesMeeiros.map(({ meeiro, abertas, bruto, desde, item }) => (
                      <div
                        key={meeiro.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 12,
                          background: ORANGE + "0d",
                          borderRadius: 8,
                          padding: "10px 14px",
                          border: `1px solid ${ORANGE}30`,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: NAVY,
                            }}
                          >
                            {meeiro.nome}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "#6b7280",
                              marginTop: 2,
                            }}
                          >
                            {abertas.length} lançamento(s) desde{" "}
                            <strong>{desde}</strong>
                          </div>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 12,
                            minWidth: 0,
                          }}
                        >
                          <div style={{ textAlign: "right" }}>
                            <div style={{ fontSize: 11, color: "#6b7280" }}>
                              Bruto em aberto
                            </div>
                            <div
                              style={{
                                fontSize: 15,
                                fontWeight: 700,
                                color: ORANGE,
                              }}
                            >
                              {fmtCurrency(bruto)}
                            </div>
                          </div>
                          <button
                            onClick={() =>
                              window.open(
                                `/imprimir/meeiro/${meeiro.id}`,
                                "_blank",
                              )
                            }
                            style={{
                              background: "#fff",
                              color: NAVY,
                              border: `1px solid ${NAVY}40`,
                              borderRadius: 8,
                              padding: "7px 14px",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Ver relatório
                          </button>
                          <button
                            onClick={() => item && openFecharMeeiro(item)}
                            style={{
                              background: NAVY,
                              color: "#fff",
                              border: "none",
                              borderRadius: 8,
                              padding: "7px 14px",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            + Fechar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Alterna entre a visão por fechamento (padrão, igual à do
                  produtor) e o saldo por meeiro (visão extra). */}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {([
                  ["fechamentos", "Fechamentos"],
                  ["saldo", "Saldo por meeiro"],
                ] as const).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setMeeiroView(k)}
                    style={{
                      background: meeiroView === k ? NAVY : "#fff",
                      color: meeiroView === k ? "#fff" : "#374151",
                      border: `1.5px solid ${meeiroView === k ? NAVY : "#e5e7eb"}`,
                      borderRadius: 8,
                      padding: "8px 16px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {meeiroView === "fechamentos" &&
                (() => {
                  const nomeMeeiro = (id: string) =>
                    parceirosState.find((p) => p.id === id)?.nome ?? "—";
                  const fechsMeeiroFiltrados = fechamentosMeeiroState
                    .filter((f) => {
                      if (fechMeeiroFiltro && f.parceiroId !== fechMeeiroFiltro) return false;
                      if (fechMeeiroStatus !== "TODOS" && (f.status === "PAGO" ? "PAGO" : "PENDENTE") !== fechMeeiroStatus)
                        return false;
                      if (
                        buscaFechMeeiro.trim() &&
                        !nomeMeeiro(f.parceiroId).toLowerCase().includes(buscaFechMeeiro.trim().toLowerCase())
                      )
                        return false;
                      return true;
                    })
                    .sort((a, b) =>
                      a.dataFim === b.dataFim
                        ? b.createdAt.localeCompare(a.createdAt)
                        : b.dataFim.localeCompare(a.dataFim),
                    );
                  const totalPagoMeeiros = fechamentosMeeiroState.reduce((s, f) => s + f.valorPago, 0);
                  const nPend = fechamentosMeeiroState.filter((f) => f.status !== "PAGO").length;
                  const nPagos = fechamentosMeeiroState.filter((f) => f.status === "PAGO").length;
                  const adiantamentosAbertos = pagamentosState
                    .filter((p) => p.status === "CONFIRMADO" && !p.fechamentoMeeiroId)
                    .sort((a, b) => b.dataPag.localeCompare(a.dataPag));
                  const card = (titulo: string, valor: React.ReactNode, cor: string, sub?: string) => (
                    <div
                      style={{
                        background: "#fff",
                        borderRadius: 12,
                        padding: "16px 20px",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                        borderLeft: `3px solid ${cor}`,
                      }}
                    >
                      <div style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}>{titulo}</div>
                      <div className="kpi-val" style={{ fontSize: 28, fontWeight: 700, color: cor, wordBreak: "break-word" }}>{valor}</div>
                      {sub && <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>{sub}</div>}
                    </div>
                  );
                  const th = (label: string, align: "left" | "right" | "center" = "left") => (
                    <th style={{ padding: "12px 10px", textAlign: align, fontWeight: 600, color: "#374151", whiteSpace: "nowrap" }}>
                      {label}
                    </th>
                  );
                  const linkBtn = (label: string, cor: string, onClick: () => void) => (
                    <button
                      onClick={onClick}
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: cor,
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        textDecoration: "underline",
                        padding: 0,
                        fontFamily: "inherit",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {label}
                    </button>
                  );
                  return (
                    <>
                      <div className="grid-4" style={{ gap: 16 }}>
                        {card("Total de Fechamentos", fechamentosMeeiroState.length, NAVY)}
                        {card("Pagamento Total Meeiros", fmtCurrency(totalPagoMeeiros), BLUE, "Líquido de todos os fechamentos")}
                        {card("Pendentes", nPend, ORANGE)}
                        {card("Pagos", nPagos, GREEN)}
                      </div>

                      {/* Filtros e ações */}
                      <div
                        style={{
                          background: "#fff",
                          borderRadius: 12,
                          boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                          padding: "16px 20px",
                        }}
                      >
                        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                          <select
                            style={{ ...inputStyle, flex: "1 1 180px", minWidth: 0, width: "auto" }}
                            value={fechMeeiroFiltro}
                            onChange={(e) => setFechMeeiroFiltro(e.target.value)}
                          >
                            <option value="">Todos os meeiros</option>
                            {parceirosState.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nome}
                              </option>
                            ))}
                          </select>
                          <select
                            style={{ ...inputStyle, flex: "1 1 140px", minWidth: 0, width: "auto" }}
                            value={fechMeeiroStatus}
                            onChange={(e) => setFechMeeiroStatus(e.target.value as "TODOS" | "PENDENTE" | "PAGO")}
                          >
                            <option value="TODOS">Todos os status</option>
                            <option value="PENDENTE">Pendente</option>
                            <option value="PAGO">Pago</option>
                          </select>
                          <div style={{ position: "relative", flex: 1, minWidth: 180 }}>
                            <FontAwesomeIcon
                              icon={faMagnifyingGlass}
                              style={{
                                position: "absolute",
                                left: 10,
                                top: "50%",
                                transform: "translateY(-50%)",
                                color: "#9ca3af",
                                fontSize: 13,
                                pointerEvents: "none",
                              }}
                            />
                            <input
                              type="text"
                              placeholder="Buscar por meeiro..."
                              value={buscaFechMeeiro}
                              onChange={(e) => setBuscaFechMeeiro(e.target.value)}
                              style={{ ...inputStyle, width: "100%", paddingLeft: 32, boxSizing: "border-box" }}
                            />
                          </div>
                          <button
                            onClick={() => abrirRelatorioFechamentos("meeiro")}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              background: "#fff",
                              color: "#374151",
                              border: "1.5px solid #e5e7eb",
                              borderRadius: 8,
                              padding: "9px 16px",
                              fontSize: 13,
                              fontWeight: 500,
                              cursor: "pointer",
                            }}
                          >
                            <FontAwesomeIcon icon={faFileLines} style={{ fontSize: 14 }} /> Relatórios
                          </button>
                          <button
                            onClick={() =>
                              setAdiantModal({
                                parceiroId: fechMeeiroFiltro,
                                valor: "",
                                data: hojeISO(),
                                formaPag: "PIX",
                                obs: "",
                              })
                            }
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              background: "#fff",
                              color: ORANGE,
                              border: `1.5px solid ${ORANGE}`,
                              borderRadius: 8,
                              padding: "9px 16px",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Adiantamento
                          </button>
                          <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                            <SelectBusca
                              value=""
                              corPlaceholder="#fff"
                              onChange={(id) => {
                                const item = pagamentosMeeiros.find((m) => m.id === id);
                                if (item) openFecharMeeiro(item);
                              }}
                              options={parceirosState.map((p) => ({ value: p.id, label: p.nome }))}
                              placeholder="+ Novo Fechamento"
                              style={{
                                ...inputStyle,
                                background: NAVY,
                                color: "#fff",
                                border: "none",
                                fontWeight: 600,
                                fontSize: 13,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Adiantamentos ainda não abatidos em fechamento */}
                      {adiantamentosAbertos.length > 0 && (
                        <div
                          style={{
                            background: "#fff",
                            borderRadius: 12,
                            boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                            padding: "16px 20px",
                          }}
                        >
                          <div style={{ fontSize: 13, fontWeight: 700, color: ORANGE, marginBottom: 10 }}>
                            Adiantamentos a abater no próximo fechamento
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {adiantamentosAbertos.map((p) => (
                              <div
                                key={p.id}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  flexWrap: "wrap",
                                  gap: 10,
                                  fontSize: 13,
                                  padding: "8px 12px",
                                  borderRadius: 8,
                                  background: ORANGE + "0d",
                                  border: `1px solid ${ORANGE}30`,
                                }}
                              >
                                <span>
                                  <strong style={{ color: NAVY }}>{nomeMeeiro(p.parceiroId)}</strong>
                                  {" — "}
                                  {fmtDate(p.dataPag)} · {p.formaPag}
                                  {p.observacao ? ` · ${p.observacao}` : ""}
                                </span>
                                <span style={{ display: "flex", gap: 14, alignItems: "center" }}>
                                  <strong style={{ color: ORANGE }}>{fmtCurrency(p.valor)}</strong>
                                  {linkBtn("excluir", "#dc2626", () => excluirAdiantamento(p))}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Tabela de fechamentos */}
                      <div
                        style={{
                          background: "#fff",
                          borderRadius: 12,
                          boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                          overflow: "hidden",
                        }}
                      >
                        <div style={{ overflowX: "auto" }}>
                          <table style={{ width: "100%", minWidth: 860, borderCollapse: "collapse", fontSize: 13 }}>
                            <thead>
                              <tr style={{ background: "#f9fafb", borderBottom: "1px solid #e5e7eb" }}>
                                {th("Meeiro")}
                                {th("Período")}
                                {th("Data Pgto")}
                                {th("Bruto", "right")}
                                {th("Embalagem", "right")}
                                {th("Vales", "right")}
                                {th("Outros desc.", "right")}
                                {th("Total Meeiro", "right")}
                                {th("Status", "center")}
                                <th
                                  style={{
                                    padding: "12px 10px",
                                    textAlign: "center",
                                    fontWeight: 600,
                                    color: "#374151",
                                    position: "sticky",
                                    right: 0,
                                    background: "#f9fafb",
                                    boxShadow: "-6px 0 6px -6px rgba(0,0,0,0.18)",
                                  }}
                                >
                                  Ações
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {fechsMeeiroFiltrados.length === 0 ? (
                                <tr>
                                  <td colSpan={10} style={{ textAlign: "center", padding: "32px 16px", color: "#9ca3af" }}>
                                    Nenhum fechamento encontrado
                                  </td>
                                </tr>
                              ) : (
                                fechsMeeiroFiltrados.map((f, i) => {
                                  const pago = f.status === "PAGO";
                                  const fundo = i % 2 === 0 ? "#fff" : "#fafafa";
                                  return (
                                    <tr key={f.id} style={{ borderBottom: "1px solid #f3f4f6", background: fundo }}>
                                      <td style={{ padding: "12px 10px", fontWeight: 600, color: NAVY }}>{nomeMeeiro(f.parceiroId)}</td>
                                      <td style={{ padding: "12px 10px", color: "#374151", whiteSpace: "nowrap" }}>
                                        {fmtDate(f.dataInicio)} — {fmtDate(f.dataFim)}
                                      </td>
                                      <td style={{ padding: "12px 10px", color: "#374151" }}>{fmtDate(f.dataPagamento)}</td>
                                      <td style={{ padding: "12px 10px", textAlign: "right", color: "#374151" }}>{fmtCurrency(f.valorBruto)}</td>
                                      <td style={{ padding: "12px 10px", textAlign: "right", color: PINK }}>{fmtCurrency(f.bandejaEmbalagem)}</td>
                                      <td style={{ padding: "12px 10px", textAlign: "right", color: PINK }}>
                                        {fmtCurrency(f.valesDinheiro + f.valesDeduzidos)}
                                      </td>
                                      <td style={{ padding: "12px 10px", textAlign: "right", color: ORANGE }}>
                                        {fmtCurrency(f.combustivel + f.creditos + f.debitosAnteriores)}
                                      </td>
                                      <td style={{ padding: "12px 10px", textAlign: "right", fontWeight: 700, color: BLUE, whiteSpace: "nowrap" }}>
                                        {fmtCurrency(f.valorPago)}
                                      </td>
                                      <td style={{ padding: "12px 10px", textAlign: "center", whiteSpace: "nowrap" }}>
                                        <span
                                          style={{
                                            background: pago ? GREEN + "20" : ORANGE + "20",
                                            color: pago ? GREEN : ORANGE,
                                            padding: "3px 10px",
                                            borderRadius: 10,
                                            fontSize: 11,
                                            fontWeight: 600,
                                          }}
                                        >
                                          {pago ? "Pago" : "Pendente"}
                                        </span>
                                      </td>
                                      <td
                                        style={{
                                          padding: "12px 10px",
                                          textAlign: "center",
                                          position: "sticky",
                                          right: 0,
                                          background: fundo,
                                          boxShadow: "-6px 0 6px -6px rgba(0,0,0,0.18)",
                                        }}
                                      >
                                        <button
                                          title="Ações"
                                          onClick={(e) => {
                                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                            const alturaMenu = 170;
                                            const top =
                                              rect.bottom + 4 + alturaMenu > window.innerHeight
                                                ? rect.top - alturaMenu
                                                : rect.bottom + 4;
                                            setFechMeeiroMenu((m) =>
                                              m?.id === f.id ? null : { id: f.id, top, right: window.innerWidth - rect.right },
                                            );
                                          }}
                                          style={{ background: "none", border: "none", cursor: "pointer", color: "#6b7280", padding: 4 }}
                                        >
                                          <FontAwesomeIcon icon={faEllipsisH} style={{ fontSize: 16 }} />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Menu de ações do fechamento */}
                      {fechMeeiroMenu &&
                        (() => {
                          const f = fechamentosMeeiroState.find((x) => x.id === fechMeeiroMenu.id);
                          if (!f) return null;
                          const pago = f.status === "PAGO";
                          const item = (label: string, cor: string, acao: () => void) => (
                            <button
                              onClick={() => {
                                setFechMeeiroMenu(null);
                                acao();
                              }}
                              style={{
                                display: "block",
                                width: "100%",
                                textAlign: "left",
                                padding: "10px 16px",
                                fontSize: 13,
                                color: cor,
                                background: "none",
                                border: "none",
                                borderBottom: "1px solid #f3f4f6",
                                cursor: "pointer",
                                fontFamily: "inherit",
                              }}
                            >
                              {label}
                            </button>
                          );
                          return (
                            <>
                              <div
                                onClick={() => setFechMeeiroMenu(null)}
                                style={{ position: "fixed", inset: 0, zIndex: 998 }}
                              />
                              <div
                                style={{
                                  position: "fixed",
                                  top: fechMeeiroMenu.top,
                                  right: fechMeeiroMenu.right,
                                  zIndex: 999,
                                  background: "#fff",
                                  borderRadius: 10,
                                  boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
                                  minWidth: 190,
                                  overflow: "hidden",
                                }}
                              >
                                {item("📄 Ver recibo", "#374151", () =>
                                  window.open(`/imprimir/fechamento-meeiro/${f.id}`, "_blank"),
                                )}
                                {item("✏️ Editar fechamento", "#374151", () => editarFechamentoMeeiro(f))}
                                {pago
                                  ? item("↩️ Desmarcar pago", ORANGE, () => statusFechamentoMeeiro(f, "PENDENTE"))
                                  : item("✅ Marcar como pago", GREEN, () => statusFechamentoMeeiro(f, "PAGO"))}
                                {!pago && item("🗑️ Excluir", "#dc2626", () => excluirFechamentoMeeiro(f))}
                              </div>
                            </>
                          );
                        })()}

                      {/* Modal de adiantamento */}
                      {adiantModal && (
                        <div
                          onClick={() => !salvandoAdiant && setAdiantModal(null)}
                          style={{
                            position: "fixed",
                            inset: 0,
                            background: "rgba(0,0,0,0.4)",
                            zIndex: 1000,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 16,
                          }}
                        >
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              background: "#fff",
                              borderRadius: 14,
                              padding: 24,
                              width: "100%",
                              maxWidth: 440,
                              display: "flex",
                              flexDirection: "column",
                              gap: 12,
                            }}
                          >
                            <div style={{ fontSize: 17, fontWeight: 700, color: NAVY }}>Adiantamento ao meeiro</div>
                            <div style={{ fontSize: 12, color: "#6b7280" }}>
                              O valor fica registrado e é abatido no próximo fechamento do meeiro. Ele continua
                              &ldquo;Em aberto&rdquo; até esse fechamento ser feito e pago.
                            </div>
                            <FormField label="Meeiro">
                              <SelectBusca
                                value={adiantModal.parceiroId}
                                onChange={(v) => setAdiantModal((m) => (m ? { ...m, parceiroId: v } : m))}
                                options={parceirosState.map((p) => ({ value: p.id, label: p.nome }))}
                                placeholder="Selecione o meeiro"
                                style={inputStyle}
                              />
                            </FormField>
                            <div className="grid-2" style={{ gap: 10 }}>
                              <FormField label="Valor (R$)">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={adiantModal.valor}
                                  onChange={(e) => setAdiantModal((m) => (m ? { ...m, valor: e.target.value } : m))}
                                  style={inputStyle}
                                />
                              </FormField>
                              <FormField label="Data">
                                <input
                                  type="date"
                                  value={adiantModal.data}
                                  onChange={(e) => setAdiantModal((m) => (m ? { ...m, data: e.target.value } : m))}
                                  style={inputStyle}
                                />
                              </FormField>
                            </div>
                            <FormField label="Forma de pagamento">
                              <select
                                value={adiantModal.formaPag}
                                onChange={(e) => setAdiantModal((m) => (m ? { ...m, formaPag: e.target.value } : m))}
                                style={inputStyle}
                              >
                                <option value="PIX">PIX</option>
                                <option value="DINHEIRO">Dinheiro</option>
                                <option value="TRANSFERENCIA">Transferência</option>
                              </select>
                            </FormField>
                            <FormField label="Observação (opcional)">
                              <input
                                value={adiantModal.obs}
                                onChange={(e) => setAdiantModal((m) => (m ? { ...m, obs: e.target.value } : m))}
                                style={inputStyle}
                              />
                            </FormField>
                            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
                              <button
                                onClick={() => setAdiantModal(null)}
                                disabled={salvandoAdiant}
                                style={{
                                  background: "#fff",
                                  border: "1.5px solid #e5e7eb",
                                  borderRadius: 8,
                                  padding: "9px 16px",
                                  fontSize: 13,
                                  cursor: "pointer",
                                  fontFamily: "inherit",
                                }}
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={salvarAdiantamento}
                                disabled={salvandoAdiant}
                                style={{
                                  background: ORANGE,
                                  color: "#fff",
                                  border: "none",
                                  borderRadius: 8,
                                  padding: "9px 18px",
                                  fontSize: 13,
                                  fontWeight: 700,
                                  cursor: salvandoAdiant ? "wait" : "pointer",
                                  fontFamily: "inherit",
                                }}
                              >
                                {salvandoAdiant ? "Salvando…" : "Registrar adiantamento"}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

              {meeiroView === "saldo" && (
                <>
              {/* Summary cards */}
              <div className="grid-3" style={{ gap: 16 }}>
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    borderLeft: `3px solid ${NAVY}`,
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}
                  >
                    Total de Fechamentos
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: NAVY }}>
                    {fechamentosMeeiroState.length}
                  </div>
                </div>
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    borderLeft: `3px solid ${ORANGE}`,
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}
                  >
                    Em aberto
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: ORANGE }}>
                    {filtradosAberto.length}
                  </div>
                </div>
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    borderLeft: `3px solid ${GREEN}`,
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}
                  >
                    Quitados
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: GREEN }}>
                    {filtradosQuitados.length}
                  </div>
                </div>
              </div>

              {/* Filter / action bar */}
              <div
                style={{
                  background: "#fff",
                  borderRadius: 12,
                  boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                  padding: "16px 20px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <select
                    style={{ ...inputStyle, width: 200 }}
                    value={pagamentoFiltroProdutor}
                    onChange={(e) =>
                      setPagamentoFiltroProdutor(e.target.value)
                    }
                  >
                    <option value="">Todos os produtores</option>
                    {produtoresState.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                  <select
                    style={{ ...inputStyle, width: 150 }}
                    value={pagamentoStatus}
                    onChange={(e) =>
                      setPagamentoStatus(e.target.value as "aberto" | "quitado")
                    }
                  >
                    <option value="aberto">Em aberto</option>
                    <option value="quitado">Quitados</option>
                  </select>
                  <div style={{ position: "relative", flex: 1, minWidth: 180 }}>
                    <FontAwesomeIcon
                      icon={faMagnifyingGlass}
                      style={{
                        position: "absolute",
                        left: 10,
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: "#9ca3af",
                        fontSize: 13,
                        pointerEvents: "none",
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Buscar por meeiro..."
                      value={searchPagamento}
                      onChange={(e) => setSearchPagamento(e.target.value)}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        paddingLeft: 32,
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                  <div style={{ flex: "0 0 auto" }} />
                  {/* Antes pulava para a aba "Notas de lançamento". Agora abre o
                      relatório de fechamentos do meeiro: busca o nome e o
                      período, e a tela seguinte escolhe o que vai no PDF. */}
                  <button
                    onClick={() => abrirRelatorioFechamentos("meeiro")}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      background: "#fff",
                      color: "#374151",
                      border: "1.5px solid #e5e7eb",
                      borderRadius: 8,
                      padding: "9px 16px",
                      fontSize: 13,
                      fontWeight: 500,
                      cursor: "pointer",
                    }}
                  >
                    <FontAwesomeIcon
                      icon={faFileLines}
                      style={{ fontSize: 14 }}
                    />{" "}
                    Relatórios
                  </button>
                  <button
                    onClick={() => {
                      setHistBuscaNome("");
                      setHistDataInicio("");
                      setHistDataFim("");
                      setShowHistoricoPag(true);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      background: NAVY,
                      color: "#fff",
                      border: "none",
                      borderRadius: 8,
                      padding: "9px 18px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <FontAwesomeIcon
                      icon={faClipboardList}
                      style={{ fontSize: 14 }}
                    />{" "}
                    Histórico de pagamentos
                  </button>
                </div>
              </div>

              {/* Table */}
              <div
                style={{
                  background: "#fff",
                  borderRadius: 12,
                  boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                  overflow: "hidden",
                }}
              >
                {/* Mesmo caso da tabela de fechamentos do produtor: sem a faixa
                    de rolagem a coluna "Ações" fica cortada fora do card. */}
                <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    minWidth: 860,
                    borderCollapse: "collapse",
                    fontSize: 13,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#f9fafb",
                        borderBottom: "1px solid #e5e7eb",
                      }}
                    >
                      {[
                        { label: "Meeiro", align: "left" as const },
                        { label: "Chave PIX", align: "left" as const },
                        { label: "Valor a receber", align: "right" as const },
                        { label: "Emprést aberto", align: "right" as const },
                        { label: "Desc emprést.", align: "right" as const },
                        {
                          label: "Valor final a pagar",
                          align: "right" as const,
                        },
                        { label: "Status", align: "center" as const },
                        { label: "Ações", align: "center" as const },
                      ].map((h) => (
                        <th
                          key={h.label}
                          style={{
                            padding: "12px 16px",
                            textAlign: h.align,
                            fontWeight: 600,
                            color: "#374151",
                            // "Ações" fixada à direita: continua alcançável com
                            // a tabela rolando na horizontal.
                            ...(h.label === "Ações" && {
                              position: "sticky" as const,
                              right: 0,
                              background: "#f9fafb",
                              boxShadow: "-6px 0 6px -6px rgba(0,0,0,0.18)",
                            }),
                          }}
                        >
                          {h.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {lista.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          style={{
                            textAlign: "center",
                            padding: "32px 16px",
                            color: "#9ca3af",
                          }}
                        >
                          {searchPagamento || pagamentoFiltroProdutor
                            ? "Nenhum resultado encontrado"
                            : pagamentoStatus === "aberto"
                              ? "Nenhum pagamento em aberto"
                              : "Nenhum pagamento quitado"}
                        </td>
                      </tr>
                    ) : (
                      lista.map((p, i) => (
                        <tr
                          key={p.id}
                          style={{
                            borderBottom: "1px solid #f3f4f6",
                            background: i % 2 === 0 ? "#fff" : "#fafafa",
                          }}
                        >
                          <td
                            style={{
                              padding: "12px 16px",
                              fontWeight: 600,
                              color: NAVY,
                              textTransform: "uppercase",
                            }}
                          >
                            {p.nome}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              color: "#374151",
                            }}
                          >
                            {p.chavePix ?? "—"}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: "#374151",
                            }}
                          >
                            {fmtCurrency(p.valorReceber)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: ORANGE,
                            }}
                          >
                            {fmtCurrency(p.emprestimo)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: PINK,
                            }}
                          >
                            {fmtCurrency(p.descEmprestimo)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: "#374151",
                              fontWeight: 600,
                            }}
                          >
                            {fmtCurrency(p.valorFinal)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "center",
                            }}
                          >
                            <span
                              style={{
                                background:
                                  p.emAberto
                                    ? ORANGE + "20"
                                    : GREEN + "20",
                                color: p.emAberto ? ORANGE : GREEN,
                                padding: "3px 10px",
                                borderRadius: 10,
                                fontSize: 11,
                                fontWeight: 600,
                              }}
                            >
                              {p.emAberto ? "Em aberto" : "Quitado"}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "center",
                              position: "sticky",
                              right: 0,
                              background: "#fff",
                              boxShadow: "-6px 0 6px -6px rgba(0,0,0,0.18)",
                            }}
                          >
                            <button
                              onClick={(e) => {
                                const rect = (
                                  e.currentTarget as HTMLElement
                                ).getBoundingClientRect();
                                setPagarMenuPos({
                                  top:
                                    rect.bottom + 4 + 100 > window.innerHeight
                                      ? rect.top - 100
                                      : rect.bottom + 4,
                                  right: window.innerWidth - rect.right - 8,
                                });
                                setPagarMenuId(
                                  pagarMenuId === p.id ? null : p.id,
                                );
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                color: "#6b7280",
                                padding: 4,
                              }}
                            >
                              <FontAwesomeIcon
                                icon={faEllipsisH}
                                style={{ fontSize: 16 }}
                              />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
                </>
              )}
            </div>
          );
        })()}

      {activeTab === "pagamento-produtor" &&
        (() => {
          const fechFiltrados = fechamentosState.filter((f) => {
            if (fechProdutorFilter && f.produtorId !== fechProdutorFilter)
              return false;
            if (fechStatusFilter !== "TODOS" && f.status !== fechStatusFilter)
              return false;
            if (
              searchFech.trim() &&
              !f.produtorNome.toLowerCase().includes(searchFech.toLowerCase())
            )
              return false;
            return true;
          });

          // Valor líquido do produtor em cada fechamento — mesma fórmula do
          // recibo (lib/fechamento-calc): bruto do produtor menos a fatia
          // rateada das deduções menos os vales vinculados.
          // Um valor pago informado à mão na edição do fechamento prevalece
          // sobre o cálculo.
          const liquidoProdutor = (f: FechamentoRecord) => {
            if (f.valorPago != null) return f.valorPago;
            const ini = new Date(f.dataInicio).getTime();
            const fim = new Date(f.dataFim).getTime();
            const doPeriodo = colheitas.filter((c) => {
              if (c.produtorId !== f.produtorId) return false;
              const t = new Date(c.data).getTime();
              return t >= ini && t <= fim;
            });
            const valesVinculados = valesState
              .filter((v) => v.fechamentoId === f.id)
              .reduce((s, v) => s + v.valor, 0);
            return calcularFechamento(
              doPeriodo,
              {
                combustivel: f.combustivel,
                bandejaEmbalagem: f.bandejaEmbalagem,
                valesDinheiro: f.valesDinheiro,
                creditos: f.creditos,
                debitosAnteriores: f.debitosAnteriores,
              },
              valesVinculados,
            ).produtor.liquido;
          };
          const totaisProdutor = new Map<string, number>(
            fechamentosState.map((f) => [f.id, liquidoProdutor(f)]),
          );
          const totalPagamentoProdutor = fechamentosState.reduce(
            (s, f) => s + (totaisProdutor.get(f.id) ?? 0),
            0,
          );

          // Produtores com lançamentos em aberto (após último fechamento)
          const pendentes = produtoresState
            .map((prod) => {
              const ultFech = fechamentosState
                .filter((f) => f.produtorId === prod.id)
                .sort(
                  (a, b) =>
                    new Date(b.dataFim).getTime() -
                    new Date(a.dataFim).getTime(),
                )[0];
              const desde = ultFech
                ? new Date(new Date(ultFech.dataFim).getTime() + 86400000)
                : new Date(0);
              const abertas = colheitas.filter(
                (c) => c.produtorId === prod.id && new Date(c.data) >= desde,
              );
              const bruto = abertas.reduce(
                (s, c) => s + (c.quantidadeTotal - c.descarte) * c.preco,
                0,
              );
              const periodoInicio = ultFech
                ? desde
                : abertas.length > 0
                  ? new Date(
                      Math.min(...abertas.map((c) => new Date(c.data).getTime())),
                    )
                  : new Date();
              return {
                prod,
                abertas,
                bruto,
                desde: ultFech ? since(ultFech.dataFim) : "sempre",
                periodoInicio,
              };
            })
            .filter((x) => x.abertas.length > 0);

          async function handleSaveFech() {
            if (!fechForm.produtorId) {
              setFechError("Produtor é obrigatório");
              return;
            }
            if (!fechForm.dataInicio || !fechForm.dataFim) {
              setFechError("Período é obrigatório");
              return;
            }
            if (!fechForm.dataPagamento) {
              setFechError("Data de pagamento é obrigatória");
              return;
            }
            if (diasJaPagosNoPeriodo.length > 0) {
              setFechError(
                `O período inclui colheita já paga em ${diasJaPagosNoPeriodo.map((d) => fmtDate(d)).join(", ")}. Ajuste as datas.`,
              );
              return;
            }
            if (
              diasAbertosForaProdutor.length > 0 &&
              !window.confirm(
                `Os lançamentos de ${diasAbertosForaProdutor.map((d) => fmtDate(d)).join(", ")} ficam FORA deste fechamento e continuam em aberto. Salvar mesmo assim?`,
              )
            ) {
              return;
            }
            if (temPrecoInvalido(fechPrecos)) {
              setFechError("Há um preço de caixa inválido. Ele precisa ser maior que zero.");
              return;
            }
            setSavingFech(true);
            setFechError("");
            try {
              const res = await fetch("/api/fechamento", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  produtorId: fechForm.produtorId,
                  dataInicio: fechForm.dataInicio,
                  dataFim: fechForm.dataFim,
                  dataPagamento: fechForm.dataPagamento,
                  datasAdicionais: fechDatasAdicionais,
                  combustivel: fechDebitarBandeja ? Number(fechForm.combustivel) || 0 : 0,
                  bandejaEmbalagem: fechDebitarBandeja ? Number(fechForm.bandejaEmbalagem) || 0 : 0,
                  // Os vales marcados vão só em `valeIds`: viram abatimento
                  // pessoal do produtor (100% dele, sem rateio). Somá-los aqui
                  // também faria o mesmo valor ser descontado duas vezes.
                  valesDinheiro: fechDebitarBandeja ? Number(fechForm.valesDinheiro) || 0 : 0,
                  creditos: fechDebitarBandeja ? Number(fechForm.creditos) || 0 : 0,
                  debitosAnteriores: fechDebitarBandeja ? Number(fechForm.debitosAnteriores) || 0 : 0,
                  valeIds: fechValesSelecionados,
                  precos: precosParaEnviar(fechPrecos),
                }),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                setFechError(err?.error ?? "Erro ao salvar");
                return;
              }
              const saved = await res.json();
              const produtor = produtoresState.find(
                (p) => p.id === saved.produtorId,
              );
              const record: FechamentoRecord = {
                id: saved.id,
                produtorId: saved.produtorId,
                produtorNome: produtor?.nome ?? saved.produtor?.nome ?? "",
                dataInicio: saved.dataInicio,
                dataFim: saved.dataFim,
                dataPagamento: saved.dataPagamento,
                combustivel: saved.combustivel,
                bandejaEmbalagem: saved.bandejaEmbalagem,
                valesDinheiro: saved.valesDinheiro,
                creditos: saved.creditos,
                debitosAnteriores: saved.debitosAnteriores,
                status: saved.status,
                createdAt: saved.createdAt,
              };
              setFechamentosState((prev) => [record, ...prev]);
              if (fechValesSelecionados.length > 0) {
                setValesState((prev) =>
                  prev.map((v) =>
                    fechValesSelecionados.includes(v.id)
                      ? { ...v, status: "DESCONTADO", fechamentoId: saved.id }
                      : v,
                  ),
                );
              }
              setFechValesSelecionados([]);
              setFechDebitarBandeja(true);
              setShowFechModal(false);
              // Traz do servidor os preços acertados nas colheitas.
              if (precosParaEnviar(fechPrecos).length > 0) router.refresh();
              toast.success("Fechamento criado", produtor?.nome ?? "");
              window.open(`/imprimir/pagamento/${saved.id}`, "_blank");
            } catch {
              setFechError("Erro ao salvar");
            } finally {
              setSavingFech(false);
            }
          }

          async function handleMarcarPago(id: string) {
            try {
              const res = await fetch(`/api/fechamento/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "PAGO" }),
              });
              if (!res.ok) throw new Error();
              setFechamentosState((prev) =>
                prev.map((f) => (f.id === id ? { ...f, status: "PAGO" } : f)),
              );
              toast.success("Marcado como pago");
            } catch {
              toast.error("Erro ao atualizar");
            }
          }

          async function handleDeleteFech() {
            if (!deleteFechTarget) return;
            setDeletingFech(true);
            try {
              await fetch(`/api/fechamento/${deleteFechTarget.id}`, {
                method: "DELETE",
              });
              setFechamentosState((prev) =>
                prev.filter((f) => f.id !== deleteFechTarget.id),
              );
              setDeleteFechTarget(null);
              router.refresh();
              toast.success("Fechamento excluído");
            } catch {
              toast.error("Erro ao excluir");
            } finally {
              setDeletingFech(false);
            }
          }

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {/* Lançamentos em aberto */}
              {pendentes.length > 0 && (
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    padding: "16px 20px",
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: ORANGE,
                      marginBottom: 12,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span>⚠️</span> Lançamentos em aberto (sem fechamento)
                  </div>
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    {pendentes.map(({ prod, abertas, bruto, desde, periodoInicio }) => (
                      <div
                        key={prod.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 12,
                          background: ORANGE + "0d",
                          borderRadius: 8,
                          padding: "10px 14px",
                          border: `1px solid ${ORANGE}30`,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: NAVY,
                            }}
                          >
                            {prod.nome}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "#6b7280",
                              marginTop: 2,
                            }}
                          >
                            {abertas.length} lançamento(s) desde{" "}
                            <strong>{desde}</strong>
                          </div>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 12,
                            minWidth: 0,
                          }}
                        >
                          <div style={{ textAlign: "right" }}>
                            <div style={{ fontSize: 11, color: "#6b7280" }}>
                              Bruto em aberto
                            </div>
                            <div
                              style={{
                                fontSize: 15,
                                fontWeight: 700,
                                color: ORANGE,
                              }}
                            >
                              {fmtCurrency(bruto)}
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              const hoje = new Date();
                              const relevantes = custosState.filter(
                                (c) =>
                                  c.produtorId === prod.id &&
                                  new Date(c.data) >= periodoInicio &&
                                  new Date(c.data) <= hoje,
                              );
                              const valesAbertos = valesState
                                .filter(
                                  (v) =>
                                    v.produtorId === prod.id &&
                                    v.status === "ABERTO",
                                )
                                .reduce((s, v) => s + v.valor, 0);
                              setRelatorioPreview(
                                buildRelatorioProdutor(
                                  prod,
                                  abertas,
                                  {
                                    combustivel: relevantes.reduce(
                                      (s, c) => s + c.combustivel,
                                      0,
                                    ),
                                    bandejaEmbalagem: relevantes.reduce(
                                      (s, c) => s + c.bandejaEmbalagem,
                                      0,
                                    ),
                                    valesDinheiro: relevantes.reduce(
                                      (s, c) => s + c.valesDinheiro,
                                      0,
                                    ),
                                    creditos: relevantes.reduce(
                                      (s, c) => s + c.creditos,
                                      0,
                                    ),
                                    debitosAnteriores: relevantes.reduce(
                                      (s, c) => s + c.debitosAnteriores,
                                      0,
                                    ),
                                  },
                                  valesAbertos,
                                  0,
                                  `${fmtDate(periodoInicio.toISOString())} a ${fmtDate(hoje.toISOString())}`,
                                ),
                              );
                            }}
                            style={{
                              background: "#fff",
                              color: NAVY,
                              border: `1px solid ${NAVY}40`,
                              borderRadius: 8,
                              padding: "7px 14px",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Ver relatório
                          </button>
                          <button
                            onClick={() => {
                              setFechError("");
                              setFechForm({
                                ...emptyFechForm,
                                produtorId: prod.id,
                              });
                              setFechAjustar(false);
                              setFechDebitarBandeja(true);
                              setFechValesSelecionados([]);
                              setFechDatasAdicionais([hojeISO()]);
                              setFechCalNav({ year: new Date().getFullYear(), month: new Date().getMonth() });
                              setShowFechModal(true);
                            }}
                            style={{
                              background: NAVY,
                              color: "#fff",
                              border: "none",
                              borderRadius: 8,
                              padding: "7px 14px",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            + Fechar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Summary cards */}
              <div className="grid-4" style={{ gap: 16 }}>
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    borderLeft: `3px solid ${NAVY}`,
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}
                  >
                    Total de Fechamentos
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: NAVY }}>
                    {fechamentosState.length}
                  </div>
                </div>
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    borderLeft: `3px solid ${BLUE}`,
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}
                  >
                    Pagamento Total Produtor
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: BLUE }}>
                    {fmtCurrency(totalPagamentoProdutor)}
                  </div>
                  <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>
                    Líquido de todos os fechamentos
                  </div>
                </div>
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    borderLeft: `3px solid ${ORANGE}`,
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}
                  >
                    Pendentes
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: ORANGE }}>
                    {
                      fechamentosState.filter((f) => f.status === "PENDENTE")
                        .length
                    }
                  </div>
                </div>
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    padding: "16px 20px",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    borderLeft: `3px solid ${GREEN}`,
                  }}
                >
                  <div
                    style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}
                  >
                    Pagos
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: GREEN }}>
                    {fechamentosState.filter((f) => f.status === "PAGO").length}
                  </div>
                </div>
              </div>

              {/* Filter / action bar */}
              <div
                style={{
                  background: "#fff",
                  borderRadius: 12,
                  boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                  padding: "16px 20px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <select
                    style={{ ...inputStyle, width: 200 }}
                    value={fechProdutorFilter}
                    onChange={(e) => setFechProdutorFilter(e.target.value)}
                  >
                    <option value="">Todos os produtores</option>
                    {produtoresState.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                  <select
                    style={{ ...inputStyle, width: 150 }}
                    value={fechStatusFilter}
                    onChange={(e) =>
                      setFechStatusFilter(
                        e.target.value as "TODOS" | "PENDENTE" | "PAGO",
                      )
                    }
                  >
                    <option value="TODOS">Todos os status</option>
                    <option value="PENDENTE">Pendente</option>
                    <option value="PAGO">Pago</option>
                  </select>
                  <div style={{ position: "relative", flex: 1, minWidth: 180 }}>
                    <FontAwesomeIcon
                      icon={faMagnifyingGlass}
                      style={{
                        position: "absolute",
                        left: 10,
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: "#9ca3af",
                        fontSize: 13,
                        pointerEvents: "none",
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Buscar por produtor..."
                      value={searchFech}
                      onChange={(e) => setSearchFech(e.target.value)}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        paddingLeft: 32,
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                  <div style={{ flex: "0 0 auto" }} />
                  {/* Mesmo relatório da aba de meeiros, aqui sobre os
                      fechamentos do produtor. */}
                  <button
                    onClick={() => abrirRelatorioFechamentos("produtor")}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      background: "#fff",
                      color: "#374151",
                      border: "1.5px solid #e5e7eb",
                      borderRadius: 8,
                      padding: "9px 16px",
                      fontSize: 13,
                      fontWeight: 500,
                      cursor: "pointer",
                    }}
                  >
                    <FontAwesomeIcon
                      icon={faFileLines}
                      style={{ fontSize: 14 }}
                    />{" "}
                    Relatórios
                  </button>
                  <button
                    onClick={() => {
                      setFechError("");
                      setFechForm(emptyFechForm);
                      setFechDebitarBandeja(true);
                      setFechValesSelecionados([]);
                      setFechDatasAdicionais([hojeISO()]);
                      setFechCalNav({ year: new Date().getFullYear(), month: new Date().getMonth() });
                      setShowFechModal(true);
                    }}
                    style={{
                      background: NAVY,
                      color: "#fff",
                      border: "none",
                      borderRadius: 8,
                      padding: "9px 18px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                    }}
                  >
                    <FontAwesomeIcon icon={faPlus} />
                    Novo Fechamento
                  </button>
                </div>
              </div>

              {/* Table */}
              <div
                style={{
                  background: "#fff",
                  borderRadius: 12,
                  boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                  overflow: "hidden",
                }}
              >
                {/* São 10 colunas: sem esta faixa de rolagem o `overflow:
                    hidden` do card cortava a coluna "Ações" fora da tela, e não
                    havia como chegar no menu de cada fechamento. */}
                <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    minWidth: 940,
                    borderCollapse: "collapse",
                    fontSize: 13,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#f9fafb",
                        borderBottom: "1px solid #e5e7eb",
                      }}
                    >
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "left",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Produtor
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "left",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Período
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "left",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Data Pgto
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "right",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Vales Emb.
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "right",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Vales Din.
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "right",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Créditos
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "right",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Déb. Ant.
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "right",
                          fontWeight: 600,
                          color: "#374151",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Total Produtor
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "center",
                          fontWeight: 600,
                          color: "#374151",
                        }}
                      >
                        Status
                      </th>
                      {/* Fixada à direita: mesmo com a tabela rolando, o menu de
                          cada fechamento continua alcançável sem arrastar. */}
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "center",
                          fontWeight: 600,
                          color: "#374151",
                          position: "sticky",
                          right: 0,
                          background: "#f9fafb",
                          boxShadow: "-6px 0 6px -6px rgba(0,0,0,0.18)",
                        }}
                      >
                        Ações
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {fechFiltrados.length === 0 ? (
                      <tr>
                        <td
                          colSpan={10}
                          style={{
                            textAlign: "center",
                            padding: "32px 16px",
                            color: "#9ca3af",
                          }}
                        >
                          Nenhum fechamento encontrado
                        </td>
                      </tr>
                    ) : (
                      fechFiltrados.map((f, i) => (
                        <tr
                          key={f.id}
                          style={{
                            borderBottom: "1px solid #f3f4f6",
                            background: i % 2 === 0 ? "#fff" : "#fafafa",
                          }}
                        >
                          <td
                            style={{
                              padding: "12px 16px",
                              fontWeight: 600,
                              color: NAVY,
                            }}
                          >
                            {f.produtorNome}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              color: "#374151",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {fmtDate(f.dataInicio)} — {fmtDate(f.dataFim)}
                          </td>
                          <td
                            style={{ padding: "12px 16px", color: "#374151" }}
                          >
                            {fmtDate(f.dataPagamento)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: PINK,
                            }}
                          >
                            {fmtCurrency(f.bandejaEmbalagem)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: PINK,
                            }}
                          >
                            {fmtCurrency(f.valesDinheiro)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: GREEN,
                            }}
                          >
                            {fmtCurrency(f.creditos)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              color: ORANGE,
                            }}
                          >
                            {fmtCurrency(f.debitosAnteriores)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "right",
                              fontWeight: 700,
                              color: BLUE,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {fmtCurrency(totaisProdutor.get(f.id) ?? 0)}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "center",
                            }}
                          >
                            <span
                              style={{
                                background:
                                  f.status === "PAGO"
                                    ? GREEN + "20"
                                    : ORANGE + "20",
                                color: f.status === "PAGO" ? GREEN : ORANGE,
                                padding: "3px 10px",
                                borderRadius: 10,
                                fontSize: 11,
                                fontWeight: 600,
                              }}
                            >
                              {f.status === "PAGO" ? "Pago" : "Pendente"}
                            </span>
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              textAlign: "center",
                              position: "sticky",
                              right: 0,
                              background: "#fff",
                              boxShadow: "-6px 0 6px -6px rgba(0,0,0,0.18)",
                            }}
                          >
                            <button
                              onClick={(e) => {
                                const rect = (
                                  e.currentTarget as HTMLElement
                                ).getBoundingClientRect();
                                const top =
                                  rect.bottom + 4 + 120 > window.innerHeight
                                    ? rect.top - 120
                                    : rect.bottom + 4;
                                setFechMenuPos({
                                  top,
                                  right: window.innerWidth - rect.right,
                                });
                                setFechMenuId(
                                  fechMenuId === f.id ? null : f.id,
                                );
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                color: "#6b7280",
                                padding: 4,
                              }}
                            >
                              <FontAwesomeIcon
                                icon={faEllipsisH}
                                style={{ fontSize: 16 }}
                              />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>

              {Object.keys(custosPorProdutor).length > 0 && (
                <div
                  style={{
                    background: "#fff",
                    borderRadius: 12,
                    boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
                    padding: "16px 20px",
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: NAVY,
                      marginBottom: 12,
                    }}
                  >
                    Insumos e deduções registradas nos lançamentos
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    {Object.entries(custosPorProdutor).map(([prodId, c]) => {
                      const prod = produtoresState.find((p) => p.id === prodId);
                      const temValor =
                        c.combustivel ||
                        c.bandejaEmbalagem ||
                        c.valesDinheiro ||
                        c.creditos ||
                        c.debitosAnteriores;
                      if (!temValor) return null;
                      return (
                        <div
                          key={prodId}
                          style={{
                            background: "#f8fafc",
                            borderRadius: 10,
                            padding: "12px 16px",
                            border: "1px solid #e5e7eb",
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 700,
                              color: BLUE,
                              marginBottom: 8,
                            }}
                          >
                            {prod?.nome ?? prodId}
                          </div>
                          <div
                            className="kpi-grid-5"
                            style={{ marginBottom: 0 }}
                          >
                            <div
                              style={{
                                background: "#fff",
                                borderRadius: 8,
                                padding: "8px 12px",
                                border: "1px solid #e5e7eb",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "#6b7280",
                                  marginBottom: 2,
                                }}
                              >
                                Combustível
                              </div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 700,
                                  color: NAVY,
                                }}
                              >
                                {fmtCurrency(c.combustivel)}
                              </div>
                            </div>
                            <div
                              style={{
                                background: "#fff",
                                borderRadius: 8,
                                padding: "8px 12px",
                                border: "1px solid #e5e7eb",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "#6b7280",
                                  marginBottom: 2,
                                }}
                              >
                                Bandeja/Embalagens
                              </div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 700,
                                  color: NAVY,
                                }}
                              >
                                {fmtCurrency(c.bandejaEmbalagem)}
                              </div>
                            </div>
                            <div
                              style={{
                                background: "#fff",
                                borderRadius: 8,
                                padding: "8px 12px",
                                border: "1px solid #e5e7eb",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "#6b7280",
                                  marginBottom: 2,
                                }}
                              >
                                Vales Dinheiro
                              </div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 700,
                                  color: PINK,
                                }}
                              >
                                {fmtCurrency(c.valesDinheiro)}
                              </div>
                            </div>
                            <div
                              style={{
                                background: "#fff",
                                borderRadius: 8,
                                padding: "8px 12px",
                                border: "1px solid #e5e7eb",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "#6b7280",
                                  marginBottom: 2,
                                }}
                              >
                                Créditos Coleta/Film.
                              </div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 700,
                                  color: ORANGE,
                                }}
                              >
                                {fmtCurrency(c.creditos)}
                              </div>
                            </div>
                            <div
                              style={{
                                background: "#fff",
                                borderRadius: 8,
                                padding: "8px 12px",
                                border: "1px solid #e5e7eb",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "#6b7280",
                                  marginBottom: 2,
                                }}
                              >
                                Débitos Anteriores
                              </div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 700,
                                  color: PINK,
                                }}
                              >
                                {fmtCurrency(c.debitosAnteriores)}
                              </div>
                            </div>
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "#9ca3af",
                              marginTop: 8,
                            }}
                          >
                            Baseado em {c.lancamentos.length} lançamento(s) —
                            último: {fmtDate(c.lancamentos[0]?.data ?? null)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Create modal */}
              <AnimatePresence>
                {showFechModal && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setShowFechModal(false)}
                      style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(0,0,0,0.35)",
                        zIndex: 40,
                      }}
                    />
                    <div
                      style={{
                        position: "fixed",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        paddingLeft: "var(--sidebar-w, 248px)",
                        zIndex: 50,
                        pointerEvents: "none",
                      }}
                    >
                      <motion.div
                        initial={{ opacity: 0, y: 40 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 40 }}
                        style={{
                          width: 520,
                          maxHeight: "90vh",
                          overflowY: "auto",
                          background: "#fff",
                          borderRadius: 16,
                          padding: "28px 32px",
                          boxShadow: "0 8px 40px rgba(0,0,0,0.18)",
                          pointerEvents: "auto",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: 20,
                          }}
                        >
                          <h2
                            style={{
                              fontSize: 18,
                              fontWeight: 700,
                              color: NAVY,
                              margin: 0,
                            }}
                          >
                            Novo Fechamento
                          </h2>
                          <button
                            onClick={() => setShowFechModal(false)}
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              color: "#9ca3af",
                              padding: 4,
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faXmark}
                              style={{ fontSize: 18 }}
                            />
                          </button>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 14,
                          }}
                        >
                          {/* Produtor */}
                          <FormField label="Produtor *">
                            <select
                              style={inputStyle}
                              value={fechForm.produtorId}
                              onChange={(e) => {
                                setFechForm((f) => ({
                                  ...f,
                                  produtorId: e.target.value,
                                }));
                                setFechAjustar(false);
                                setFechDebitarBandeja(true);
                                setFechValesSelecionados([]);
                              }}
                            >
                              <option value="">Selecione o produtor</option>
                              {produtoresState.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.nome}
                                </option>
                              ))}
                            </select>
                          </FormField>

                          {fechForm.produtorId &&
                            (() => {
                              const prod = produtoresState.find(
                                (p) => p.id === fechForm.produtorId,
                              );
                              if (!prod) return null;
                              const inicio = new Date(fechForm.dataInicio);
                              const fim = new Date(
                                (fechForm.dataFim || fechForm.dataInicio) +
                                  "T23:59:59",
                              );
                              const cx = colheitas.filter(
                                (c) =>
                                  c.produtorId === fechForm.produtorId &&
                                  new Date(c.data) >= inicio &&
                                  new Date(c.data) <= fim,
                              );
                              const valesAbertosProd = valesState.filter(
                                (v) =>
                                  v.produtorId === fechForm.produtorId &&
                                  v.status === "ABERTO",
                              );
                              const valesAvulsos = valesAbertosProd
                                .filter((v) =>
                                  fechValesSelecionados.includes(v.id),
                                )
                                .reduce((s, v) => s + v.valor, 0);
                              // A mesma conta do recibo (lib/fechamento-calc), já com os
                              // preços de caixa acertados abaixo.
                              const valorDed = (v: string) =>
                                fechDebitarBandeja ? parseFloat(v) || 0 : 0;
                              const calculo = calcularFechamento(
                                comPrecosEditados(cx, fechPrecos),
                                {
                                  combustivel: valorDed(fechForm.combustivel),
                                  bandejaEmbalagem: valorDed(fechForm.bandejaEmbalagem),
                                  valesDinheiro: valorDed(fechForm.valesDinheiro),
                                  creditos: valorDed(fechForm.creditos),
                                  debitosAnteriores: valorDed(fechForm.debitosAnteriores),
                                },
                                valesAvulsos,
                              );
                              const bruto = calculo.totalBruto;
                              const ded = calculo.totalDeducoes + valesAvulsos;
                              const liquido = calculo.liquidoTotal;
                              return (
                                <>
                                  {/* Período detectado */}
                                  <div
                                    style={{
                                      background: "#f0fdf4",
                                      border: "1.5px solid #bbf7d0",
                                      borderRadius: 10,
                                      padding: "10px 14px",
                                    }}
                                  >
                                    <div
                                      style={{
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: "#059669",
                                        textTransform: "uppercase",
                                        marginBottom: 4,
                                      }}
                                    >
                                      Período em aberto detectado
                                    </div>
                                    <div className="grid-2" style={{ gap: 10 }}>
                                      <div>
                                        <div
                                          style={{
                                            fontSize: 11,
                                            color: "#6b7280",
                                            marginBottom: 2,
                                          }}
                                        >
                                          Início
                                        </div>
                                        <input
                                          type="date"
                                          style={{
                                            ...inputStyle,
                                            fontSize: 13,
                                          }}
                                          value={fechForm.dataInicio}
                                          onChange={(e) =>
                                            setFechForm((f) => ({
                                              ...f,
                                              dataInicio: e.target.value,
                                            }))
                                          }
                                        />
                                      </div>
                                      <div>
                                        <div
                                          style={{
                                            fontSize: 11,
                                            color: "#6b7280",
                                            marginBottom: 2,
                                          }}
                                        >
                                          Fim
                                        </div>
                                        <input
                                          type="date"
                                          style={{
                                            ...inputStyle,
                                            fontSize: 13,
                                          }}
                                          value={fechForm.dataFim}
                                          onChange={(e) =>
                                            setFechForm((f) => ({
                                              ...f,
                                              dataFim: e.target.value,
                                            }))
                                          }
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  {/* O período vai do menor ao maior dia clicado, então basta
                                      uma data antiga na seleção para o fechamento reabsorver
                                      colheita já paga no meio do caminho. */}
                                  {diasJaPagosNoPeriodo.length > 0 && (
                                    <div
                                      style={{
                                        background: "#fff7ed",
                                        border: "1.5px solid #fed7aa",
                                        borderRadius: 10,
                                        padding: "10px 14px",
                                      }}
                                    >
                                      <div
                                        style={{
                                          fontSize: 11,
                                          fontWeight: 700,
                                          color: "#b45309",
                                          textTransform: "uppercase",
                                          marginBottom: 4,
                                        }}
                                      >
                                        O período pega dias já pagos
                                      </div>
                                      <div style={{ fontSize: 12, color: "#92400e" }}>
                                        {diasJaPagosNoPeriodo.map((d) => fmtDate(d)).join(", ")} —
                                        essas colheitas já entraram em fechamento anterior. Ajuste
                                        o período para não pagar duas vezes.
                                      </div>
                                    </div>
                                  )}

                                  {diasAbertosForaProdutor.length > 0 && (
                                    <div
                                      style={{
                                        background: "#fef2f2",
                                        border: "1.5px solid #fecaca",
                                        borderRadius: 10,
                                        padding: "10px 14px",
                                      }}
                                    >
                                      <div
                                        style={{
                                          fontSize: 11,
                                          fontWeight: 700,
                                          color: "#b91c1c",
                                          textTransform: "uppercase",
                                          marginBottom: 4,
                                        }}
                                      >
                                        Lançamentos em aberto fora do período
                                      </div>
                                      <div style={{ fontSize: 12, color: "#991b1b", marginBottom: 8 }}>
                                        {diasAbertosForaProdutor.map((d) => fmtDate(d)).join(", ")} —
                                        essas colheitas ainda não foram pagas e não entram neste fechamento.
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const todos = [...new Set([...fechDatasAdicionais, ...diasAbertosForaProdutor])].sort();
                                          setFechDatasAdicionais(todos);
                                          setFechForm((f) => ({
                                            ...f,
                                            dataInicio: [f.dataInicio, todos[0]].sort()[0],
                                            dataFim: [f.dataFim, todos[todos.length - 1]].sort()[1],
                                          }));
                                        }}
                                        style={{ background: "#b91c1c", color: "#fff", border: "none", borderRadius: 7, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
                                      >
                                        Incluir no fechamento
                                      </button>
                                    </div>
                                  )}

                                  {/* Calendário dos dias de colheita incluídos */}
                                  <div style={{ border: "1.5px solid #e0e7ff", borderRadius: 10, padding: 14, background: "#f8faff" }}>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: NAVY, marginBottom: 10, textTransform: "uppercase" as const, letterSpacing: 0.5 }}>
                                      Dias de colheita neste fechamento *
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                                      <button
                                        onClick={() => setFechCalNav(n => { const d = new Date(n.year, n.month - 1); return { year: d.getFullYear(), month: d.getMonth() } })}
                                        style={{ background: "none", border: "1px solid #e5e7eb", borderRadius: 6, cursor: "pointer", padding: "3px 10px", fontSize: 15, color: NAVY, lineHeight: 1 }}
                                      >‹</button>
                                      <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>
                                        {new Date(fechCalNav.year, fechCalNav.month).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                                      </span>
                                      <button
                                        onClick={() => setFechCalNav(n => { const d = new Date(n.year, n.month + 1); return { year: d.getFullYear(), month: d.getMonth() } })}
                                        style={{ background: "none", border: "1px solid #e5e7eb", borderRadius: 6, cursor: "pointer", padding: "3px 10px", fontSize: 15, color: NAVY, lineHeight: 1 }}
                                      >›</button>
                                    </div>
                                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2, marginBottom: 8 }}>
                                      {["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map((d, i) => (
                                        <div key={i} style={{ textAlign: "center", fontSize: 10, color: "#9ca3af", fontWeight: 700, padding: "3px 0" }}>{d}</div>
                                      ))}
                                      {fechCalDias.pads.map((_, i) => <div key={`ep${i}`} />)}
                                      {fechCalDias.days.map(d => {
                                        const ds = `${fechCalDias.year}-${String(fechCalDias.month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                                        const sel = fechDatasAdicionais.includes(ds);
                                        const fechado = fechamentoDoDia(periodosFechadosProdutor, ds);
                                        const acertado = !!fechado;
                                        const aberto = diasAbertosProdutor.has(ds);
                                        const bloqueado = acertado && !sel;
                                        return (
                                          <button key={ds} disabled={bloqueado}
                                            title={fechado ? `Já pago no fechamento de ${fmtDate(fechado.ini)} a ${fmtDate(fechado.fim)}` : undefined}
                                            onClick={() => {
                                            const next = fechDatasAdicionais.includes(ds) ? fechDatasAdicionais.filter(x => x !== ds) : [...fechDatasAdicionais, ds];
                                            setFechDatasAdicionais(next);
                                            if (next.length > 0) {
                                              const sorted = [...next].sort();
                                              setFechForm(f => ({ ...f, dataInicio: sorted[0], dataFim: sorted[sorted.length - 1] }));
                                            }
                                          }} style={{ padding: "5px 2px", border: "none", borderRadius: 6, cursor: bloqueado ? "not-allowed" : "pointer", fontSize: 12, fontWeight: sel || acertado || aberto ? 700 : 400, background: sel ? NAVY : acertado ? "#dcfce7" : aberto ? "#fff7ed" : "transparent", color: sel ? "#fff" : acertado ? "#15803d" : aberto ? "#b45309" : "#374151", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                                            <span>{d}</span>
                                            {(acertado || aberto) && (
                                              <div style={{ display: "flex", gap: 2 }}>
                                                {acertado && <div style={{ width: 5, height: 5, borderRadius: "50%", background: sel ? "#86efac" : "#15803d" }} />}
                                                {aberto && <div style={{ width: 5, height: 5, borderRadius: "50%", background: sel ? "#fdba74" : "#b45309" }} />}
                                              </div>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 10, color: "#6b7280", marginBottom: 8 }}>
                                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                                        <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "#15803d" }} /> já fechado (não selecionável)
                                      </span>
                                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                                        <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "#b45309" }} /> lançamento em aberto
                                      </span>
                                    </div>
                                    {mesesAbertosProdutor.length > 0 && (
                                      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
                                        <span style={{ fontSize: 10, color: "#6b7280", fontWeight: 600 }}>Meses em aberto:</span>
                                        {mesesAbertosProdutor.map((m) => {
                                          const visivel = m.year === fechCalNav.year && m.month === fechCalNav.month;
                                          return (
                                            <button
                                              key={m.ym}
                                              onClick={() => setFechCalNav({ year: m.year, month: m.month })}
                                              style={{ background: visivel ? "#b45309" : "#fff7ed", color: visivel ? "#fff" : "#b45309", border: "1px solid #fed7aa", borderRadius: 20, padding: "2px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
                                            >
                                              {m.label} ({m.qtd})
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                    {fechDatasAdicionais.length > 0 ? (
                                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                        {[...fechDatasAdicionais].sort().map(ds => (
                                          <span key={ds} style={{ background: `${NAVY}20`, color: NAVY, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
                                            {new Date(ds + "T12:00:00").toLocaleDateString("pt-BR")}
                                            <button onClick={() => {
                                              const next = fechDatasAdicionais.filter(x => x !== ds);
                                              setFechDatasAdicionais(next);
                                              if (next.length > 0) { const sorted = [...next].sort(); setFechForm(f => ({ ...f, dataInicio: sorted[0], dataFim: sorted[sorted.length - 1] })); }
                                            }} style={{ background: "none", border: "none", cursor: "pointer", color: NAVY, padding: 0, fontSize: 14, lineHeight: 1 }}>×</button>
                                          </span>
                                        ))}
                                      </div>
                                    ) : (
                                      <div style={{ fontSize: 12, color: "#9ca3af", textAlign: "center", padding: "4px 0" }}>Clique nos dias de colheita que entram neste fechamento</div>
                                    )}
                                  </div>

                                  <FormField label="Data de pagamento">
                                    <input
                                      type="date"
                                      style={inputStyle}
                                      value={fechForm.dataPagamento}
                                      onChange={(e) => setFechForm(f => ({ ...f, dataPagamento: e.target.value }))}
                                    />
                                  </FormField>

                                  {/* Vales em aberto */}
                                  {valesAbertosProd.length > 0 && (
                                    <div
                                      style={{
                                        background: "#fff7ed",
                                        border: "1.5px solid #fed7aa",
                                        borderRadius: 10,
                                        padding: "10px 14px",
                                      }}
                                    >
                                      <div
                                        style={{
                                          fontSize: 11,
                                          fontWeight: 700,
                                          color: "#b45309",
                                          textTransform: "uppercase",
                                          marginBottom: 6,
                                        }}
                                      >
                                        Vales em aberto — descontar?
                                      </div>
                                      <div
                                        style={{
                                          display: "flex",
                                          flexDirection: "column",
                                          gap: 6,
                                        }}
                                      >
                                        {valesAbertosProd.map((v) => (
                                          <label
                                            key={v.id}
                                            style={{
                                              display: "flex",
                                              alignItems: "center",
                                              justifyContent: "space-between",
                                              gap: 10,
                                              cursor: "pointer",
                                              fontSize: 12,
                                              color: "#374151",
                                            }}
                                          >
                                            <span
                                              style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 8,
                                              }}
                                            >
                                              <input
                                                type="checkbox"
                                                checked={fechValesSelecionados.includes(
                                                  v.id,
                                                )}
                                                onChange={(e) =>
                                                  setFechValesSelecionados(
                                                    (prev) =>
                                                      e.target.checked
                                                        ? [...prev, v.id]
                                                        : prev.filter(
                                                            (id) =>
                                                              id !== v.id,
                                                          ),
                                                  )
                                                }
                                              />
                                              {fmtDate(v.data)}
                                              {v.observacao
                                                ? ` — ${v.observacao}`
                                                : ""}
                                            </span>
                                            <span
                                              style={{
                                                fontWeight: 700,
                                                color: "#b45309",
                                              }}
                                            >
                                              {fmtCurrency(v.valor)}
                                            </span>
                                          </label>
                                        ))}
                                      </div>
                                      {valesAvulsos > 0 && (
                                        <div
                                          style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            marginTop: 8,
                                            paddingTop: 8,
                                            borderTop: "1px solid #fed7aa",
                                            fontSize: 12,
                                          }}
                                        >
                                          <span
                                            style={{
                                              fontWeight: 700,
                                              color: "#b45309",
                                            }}
                                          >
                                            Total a descontar
                                          </span>
                                          <span
                                            style={{
                                              fontWeight: 800,
                                              color: "#b45309",
                                            }}
                                          >
                                            {fmtCurrency(valesAvulsos)}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Debitar bandeja/embalagem? */}
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      background: "#f9fafb",
                                      border: "1px solid #e5e7eb",
                                      borderRadius: 10,
                                      padding: "10px 14px",
                                    }}
                                  >
                                    <span
                                      style={{
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: "#374151",
                                      }}
                                    >
                                      Descontar deduções neste fechamento?
                                    </span>
                                    <div style={{ display: "flex", gap: 6 }}>
                                      {(
                                        [
                                          { val: true, label: "Sim" },
                                          { val: false, label: "Não" },
                                        ] as const
                                      ).map((opt) => (
                                        <button
                                          key={String(opt.val)}
                                          type="button"
                                          onClick={() =>
                                            setFechDebitarBandeja(opt.val)
                                          }
                                          style={{
                                            padding: "5px 14px",
                                            borderRadius: 8,
                                            border: `1.5px solid ${
                                              fechDebitarBandeja === opt.val
                                                ? NAVY
                                                : "#e5e7eb"
                                            }`,
                                            background:
                                              fechDebitarBandeja === opt.val
                                                ? NAVY
                                                : "#fff",
                                            color:
                                              fechDebitarBandeja === opt.val
                                                ? "#fff"
                                                : "#374151",
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: "pointer",
                                          }}
                                        >
                                          {opt.label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Preço da caixa do meeiro e do produtor */}
                                  <PrecosFechamento
                                    colheitas={cx}
                                    valor={fechPrecos}
                                    onChange={setFechPrecos}
                                  />

                                  {/* Resumo financeiro */}
                                  <div
                                    style={{
                                      background: "#f8faff",
                                      borderRadius: 10,
                                      padding: "14px 16px",
                                      border: "1.5px solid #e0e7ff",
                                      fontSize: 13,
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        marginBottom: 5,
                                      }}
                                    >
                                      <span style={{ color: "#6b7280" }}>
                                        Total Bruto ({cx.length} colheitas)
                                      </span>
                                      <span
                                        style={{ fontWeight: 600, color: NAVY }}
                                      >
                                        {fmtCurrency(bruto)}
                                      </span>
                                    </div>
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        marginBottom: 8,
                                      }}
                                    >
                                      <span style={{ color: "#6b7280" }}>
                                        Deduções
                                        <button
                                          onClick={() =>
                                            setFechAjustar((v) => !v)
                                          }
                                          style={{
                                            background: "none",
                                            border: "none",
                                            cursor: "pointer",
                                            fontSize: 11,
                                            color: NAVY,
                                            marginLeft: 6,
                                            textDecoration: "underline",
                                            padding: 0,
                                          }}
                                        >
                                          {fechAjustar ? "ocultar" : "ajustar"}
                                        </button>
                                      </span>
                                      <span
                                        style={{ fontWeight: 600, color: PINK }}
                                      >
                                        - {fmtCurrency(ded)}
                                      </span>
                                    </div>

                                    {/* Campos de ajuste colapsáveis */}
                                    {fechAjustar && fechDebitarBandeja && (
                                      <div
                                        className="grid-2"
                                        style={{
                                          background: "#fff",
                                          borderRadius: 8,
                                          padding: "10px 12px",
                                          border: "1px solid #e0e7ff",
                                          marginBottom: 10,
                                          gap: 8,
                                        }}
                                      >
                                        {[
                                          {
                                            label: "Combustível",
                                            key: "combustivel" as const,
                                          },
                                          {
                                            label: "Bandeja/Embalagem",
                                            key: "bandejaEmbalagem" as const,
                                          },
                                          {
                                            label: "Vales Dinheiro",
                                            key: "valesDinheiro" as const,
                                          },
                                          {
                                            label: "Créditos",
                                            key: "creditos" as const,
                                          },
                                          {
                                            label: "Débitos Anteriores",
                                            key: "debitosAnteriores" as const,
                                          },
                                        ].map(({ label, key }) => (
                                          <div key={key}>
                                            <div
                                              style={{
                                                fontSize: 11,
                                                color: "#6b7280",
                                                marginBottom: 3,
                                              }}
                                            >
                                              {label}
                                            </div>
                                            <input
                                              type="number"
                                              min="0"
                                              step="0.01"
                                              style={{
                                                ...inputStyle,
                                                fontSize: 13,
                                                padding: "7px 10px",
                                              }}
                                              value={fechForm[key]}
                                              onChange={(e) =>
                                                setFechForm((f) => ({
                                                  ...f,
                                                  [key]: e.target.value,
                                                }))
                                              }
                                            />
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        paddingTop: 8,
                                        borderTop: "1px solid #e0e7ff",
                                      }}
                                    >
                                      <span
                                        style={{ fontWeight: 700, color: NAVY }}
                                      >
                                        Valor Líquido Total
                                      </span>
                                      <span
                                        style={{
                                          fontWeight: 800,
                                          fontSize: 15,
                                          color: liquido >= 0 ? GREEN : PINK,
                                        }}
                                      >
                                        {fmtCurrency(liquido)}
                                      </span>
                                    </div>

                                    {calculo.meeiros.length > 0 && (
                                      <>
                                        <div
                                          style={{
                                            fontSize: 11,
                                            fontWeight: 700,
                                            color: "#9ca3af",
                                            textTransform: "uppercase",
                                            margin: "10px 0 6px",
                                          }}
                                        >
                                          Divisão
                                        </div>
                                        {calculo.meeiros.map((m) => (
                                          <div
                                            key={m.parceiroId}
                                            style={{
                                              display: "flex",
                                              justifyContent: "space-between",
                                              marginBottom: 4,
                                            }}
                                          >
                                            <span style={{ color: "#7c3aed" }}>
                                              {parceirosState.find((p) => p.id === m.parceiroId)?.nome ?? "Meeiro"} ({fmtNum(m.caixas, 0)} cx)
                                            </span>
                                            <span
                                              style={{
                                                fontWeight: 600,
                                                color: "#7c3aed",
                                              }}
                                            >
                                              {fmtCurrency(m.liquido)}
                                            </span>
                                          </div>
                                        ))}
                                        <div
                                          style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            paddingTop: 6,
                                            borderTop: "1px solid #e0e7ff",
                                            marginTop: 2,
                                          }}
                                        >
                                          <span
                                            style={{
                                              fontWeight: 700,
                                              color: NAVY,
                                            }}
                                          >
                                            {prod.nome}
                                          </span>
                                          <span
                                            style={{
                                              fontWeight: 700,
                                              color: GREEN,
                                            }}
                                          >
                                            {fmtCurrency(calculo.produtor.liquido)}
                                          </span>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </>
                              );
                            })()}

                          {fechError && (
                            <div style={{ color: PINK, fontSize: 13 }}>
                              {fechError}
                            </div>
                          )}
                          <div
                            style={{
                              display: "flex",
                              gap: 10,
                              justifyContent: "flex-end",
                              marginTop: 4,
                            }}
                          >
                            <button
                              onClick={() => setShowFechModal(false)}
                              style={{
                                background: "#f3f4f6",
                                border: "none",
                                borderRadius: 8,
                                padding: "9px 18px",
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: "pointer",
                                color: "#374151",
                              }}
                            >
                              Cancelar
                            </button>
                            <button
                              onClick={handleSaveFech}
                              disabled={savingFech || !fechForm.produtorId}
                              style={{
                                background: NAVY,
                                color: "#fff",
                                border: "none",
                                borderRadius: 8,
                                padding: "9px 20px",
                                fontSize: 13,
                                fontWeight: 600,
                                cursor:
                                  savingFech || !fechForm.produtorId
                                    ? "not-allowed"
                                    : "pointer",
                                opacity:
                                  savingFech || !fechForm.produtorId ? 0.5 : 1,
                              }}
                            >
                              {savingFech ? "Salvando..." : "Criar Fechamento"}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    </div>
                  </>
                )}
              </AnimatePresence>

              {/* Ver relatório (preview dos lançamentos em aberto, sem criar fechamento) */}
              <AnimatePresence>
                {relatorioPreview && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setRelatorioPreview(null)}
                      style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(0,0,0,0.35)",
                        zIndex: 40,
                      }}
                    />
                    <div
                      style={{
                        position: "fixed",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        paddingLeft: "var(--sidebar-w, 248px)",
                        zIndex: 50,
                        pointerEvents: "none",
                      }}
                    >
                      <motion.div
                        initial={{ opacity: 0, y: 40 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 40 }}
                        style={{
                          width: 640,
                          maxHeight: "90vh",
                          overflowY: "auto",
                          background: "#fff",
                          borderRadius: 16,
                          padding: "28px 32px",
                          boxShadow: "0 8px 40px rgba(0,0,0,0.18)",
                          pointerEvents: "auto",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: 4,
                          }}
                        >
                          <h2
                            style={{
                              fontSize: 18,
                              fontWeight: 700,
                              color: NAVY,
                              margin: 0,
                            }}
                          >
                            Recibo de Repasse ao Produtor
                          </h2>
                          <button
                            onClick={() => setRelatorioPreview(null)}
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              color: "#9ca3af",
                              padding: 4,
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faXmark}
                              style={{ fontSize: 18 }}
                            />
                          </button>
                        </div>
                        <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 16 }}>
                          Período: {relatorioPreview.periodoStr}
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 12,
                            marginBottom: 4,
                          }}
                        >
                          <span>
                            <strong>Outorgante:</strong> {EMPRESA_NOME}
                          </span>
                          <span>
                            <strong>Outorgado:</strong>{" "}
                            {relatorioPreview.prodCodigo
                              ? `${relatorioPreview.prodCodigo} — `
                              : ""}
                            {relatorioPreview.prodNome}
                          </span>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 12,
                            marginBottom: 16,
                          }}
                        >
                          <span>
                            <strong>Inscrição estadual:</strong>{" "}
                            {relatorioPreview.inscricaoEstadual ?? "—"}
                          </span>
                        </div>

                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: 13,
                            marginBottom: 16,
                          }}
                        >
                          <thead>
                            <tr style={{ background: NAVY, color: "#fff" }}>
                              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "left" }}>Data</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "left" }}>Produto</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Qtde</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Preço</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Valor total</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Repasse</th>
                            </tr>
                          </thead>
                          <tbody>
                            {relatorioPreview.colheitas.map((c) => {
                              const liquido = c.quantidadeTotal - c.descarte;
                              const preco = precoDoProdutor(c);
                              const sub = liquido * preco;
                              // Mesma conta do recibo: caixas do produtor × preço dele.
                              const repasse = dividirColheita(c).brutoProdutor;
                              return (
                                <tr key={c.id} style={{ borderTop: "1px solid #f0f1f3" }}>
                                  <td style={{ padding: "6px 8px" }}>{fmtDate(c.data)}</td>
                                  <td style={{ padding: "6px 8px" }}>
                                    {c.produtoNome}
                                    {c.qualidade ? ` — ${c.qualidade}` : ""}
                                  </td>
                                  <td style={{ padding: "6px 8px", textAlign: "right" }}>
                                    {liquido.toFixed(0)}
                                  </td>
                                  <td style={{ padding: "6px 8px", textAlign: "right" }}>
                                    {fmtCurrency(preco)}
                                  </td>
                                  <td style={{ padding: "6px 8px", textAlign: "right" }}>
                                    {fmtCurrency(sub)}
                                  </td>
                                  <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 600 }}>
                                    {fmtCurrency(repasse)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>

                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: 12,
                            marginBottom: 12,
                          }}
                        >
                          <thead>
                            <tr style={{ background: NAVY, color: "#fff" }}>
                              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Total caixas</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Valor Repasse</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Desc Emb.</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Empr. em aberto</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Abatim. emprést.</th>
                              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Valor recebido</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr style={{ textAlign: "center", fontWeight: 700 }}>
                              <td style={{ padding: "8px" }}>{relatorioPreview.totalQtd.toFixed(0)}</td>
                              <td style={{ padding: "8px" }}>{fmtCurrency(relatorioPreview.totalRepasseProdutor)}</td>
                              <td style={{ padding: "8px" }}>{fmtCurrency(relatorioPreview.descEmb)}</td>
                              <td style={{ padding: "8px" }}>{fmtCurrency(relatorioPreview.valesAbertos)}</td>
                              <td style={{ padding: "8px" }}>{fmtCurrency(relatorioPreview.abatimEmprestimo)}</td>
                              <td style={{ padding: "8px", color: NAVY }}>{fmtCurrency(relatorioPreview.valorRecebido)}</td>
                            </tr>
                          </tbody>
                        </table>

                        {relatorioPreview.outrasDeducoes > 0 && (
                          <p style={{ fontSize: 11, color: "#6b7280", margin: "0 0 10px" }}>
                            Outras deduções (combustível, créditos, débitos anteriores) já incluídas no valor recebido: -{" "}
                            {fmtCurrency(relatorioPreview.outrasDeducoes)}
                          </p>
                        )}

                        <p style={{ fontSize: 14, fontWeight: 700, margin: "0 0 16px" }}>
                          Total líquido a receber pelo produtor:{" "}
                          <span style={{ color: NAVY }}>
                            {fmtCurrency(relatorioPreview.valorRecebido)}
                          </span>
                        </p>

                        {relatorioPreview.meeiros.length > 0 && (
                          <div>
                            <p style={{ fontSize: 12, fontWeight: 700, color: NAVY, margin: "0 0 6px" }}>
                              Detalhamento por meeiro
                            </p>
                            <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
                              <thead>
                                <tr style={{ background: NAVY, color: "#fff" }}>
                                  <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "left" }}>Meeiro</th>
                                  <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>%</th>
                                  <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Valor Meeiro</th>
                                  <th style={{ border: "none", width: 24 }}></th>
                                  <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Valor Produtor</th>
                                </tr>
                              </thead>
                              <tbody>
                                {relatorioPreview.meeiros.map((m) => (
                                  <tr key={m.nome} style={{ borderTop: "1px solid #f0f1f3" }}>
                                    <td style={{ padding: "6px 8px" }}>{m.nome}</td>
                                    <td style={{ padding: "6px 8px", textAlign: "right" }}>
                                      {m.percentual.toFixed(0)}%
                                    </td>
                                    <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 600 }}>
                                      {fmtCurrency(m.valorMeeiro)}
                                    </td>
                                    <td style={{ border: "none" }}></td>
                                    <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 600 }}>
                                      {fmtCurrency(m.valorProdutor)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </motion.div>
                    </div>
                  </>
                )}
              </AnimatePresence>

              {/* Delete confirm */}
              <AnimatePresence>
                {deleteFechTarget && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setDeleteFechTarget(null)}
                      style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(0,0,0,0.35)",
                        zIndex: 40,
                      }}
                    />
                    <div
                      style={{
                        position: "fixed",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        paddingLeft: "var(--sidebar-w, 248px)",
                        zIndex: 50,
                        pointerEvents: "none",
                      }}
                    >
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        style={{
                          width: 380,
                          background: "#fff",
                          borderRadius: 16,
                          padding: "28px 32px",
                          boxShadow: "0 8px 40px rgba(0,0,0,0.18)",
                          textAlign: "center",
                          pointerEvents: "auto",
                        }}
                      >
                        <FontAwesomeIcon
                          icon={faTrash}
                          style={{
                            fontSize: 32,
                            color: PINK,
                            marginBottom: 12,
                          }}
                        />
                        <h3
                          style={{
                            fontSize: 16,
                            fontWeight: 700,
                            color: NAVY,
                            margin: "0 0 8px",
                          }}
                        >
                          Excluir Fechamento?
                        </h3>
                        <p
                          style={{
                            fontSize: 13,
                            color: "#6b7280",
                            margin: "0 0 20px",
                          }}
                        >
                          Essa ação não pode ser desfeita.
                        </p>
                        <div
                          style={{
                            display: "flex",
                            gap: 10,
                            justifyContent: "center",
                          }}
                        >
                          <button
                            onClick={() => setDeleteFechTarget(null)}
                            style={{
                              background: "#f3f4f6",
                              border: "none",
                              borderRadius: 8,
                              padding: "9px 18px",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={handleDeleteFech}
                            disabled={deletingFech}
                            style={{
                              background: PINK,
                              color: "#fff",
                              border: "none",
                              borderRadius: 8,
                              padding: "9px 18px",
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: deletingFech ? "not-allowed" : "pointer",
                              opacity: deletingFech ? 0.7 : 1,
                            }}
                          >
                            {deletingFech ? "Excluindo..." : "Excluir"}
                          </button>
                        </div>
                      </motion.div>
                    </div>
                  </>
                )}
              </AnimatePresence>
            </div>
          );
        })()}

      {activeTab === "notas" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Notas de lançamento */}
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              padding: "20px 24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 6,
              }}
            >
              <FontAwesomeIcon
                icon={faFileLines}
                style={{ fontSize: 18, color: BLUE }}
              />
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: NAVY,
                  margin: 0,
                }}
              >
                Notas de lançamento
              </h3>
            </div>
            <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 18px" }}>
              Produto, quantidades, preço unitário e total (PDF). Os filtros
              abaixo são os mesmos do relatório geral seguinte e da sidebar de
              lançamentos.
            </p>
            <div className="grid-3" style={{ marginBottom: 12 }}>
              <FormField label="Produtor">
                <select
                  style={inputStyle}
                  value={notasProdId}
                  onChange={(e) => setNotasProdId(e.target.value)}
                >
                  <option value="">Todos os produtores</option>
                  {produtoresState.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Roça (opcional)">
                <select
                  style={inputStyle}
                  value={notasRocaId}
                  onChange={(e) => setNotasRocaId(e.target.value)}
                >
                  <option value="">Todas as roças</option>
                  {rocas.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Produto (opcional)">
                <select
                  style={inputStyle}
                  value={notasProdutoId}
                  onChange={(e) => setNotasProdutoId(e.target.value)}
                >
                  <option value="">Todos os produtos</option>
                  {produtosState.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <div className="grid-2" style={{ marginBottom: 16 }}>
              <FormField label="Data inicial">
                <input
                  type="date"
                  style={inputStyle}
                  value={notasDateI}
                  onChange={(e) => setNotasDateI(e.target.value)}
                />
              </FormField>
              <FormField label="Data final">
                <input
                  type="date"
                  style={inputStyle}
                  value={notasDateF}
                  onChange={(e) => setNotasDateF(e.target.value)}
                />
              </FormField>
            </div>
            <div
              style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}
            >
              <button
                onClick={gerarNotasLancamento}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                ⬇ Baixar PDF
              </button>
              <button
                onClick={gerarNotasLancamento}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                🖨 Imprimir
              </button>
            </div>
          </div>

          {/* Relatório geral */}
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              padding: "20px 24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 6,
              }}
            >
              <FontAwesomeIcon
                icon={faFileLines}
                style={{ fontSize: 18, color: BLUE }}
              />
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: NAVY,
                  margin: 0,
                }}
              >
                Relatório geral de lançamento
              </h3>
            </div>
            <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 18px" }}>
              Período, produtor, roça e produto (opcionais). Mesmos filtros das
              Notas de lançamento acima e da sidebar de lançamentos.
            </p>
            <div className="grid-3" style={{ marginBottom: 12 }}>
              <FormField label="Produtor">
                <select
                  style={inputStyle}
                  value={notasProdId}
                  onChange={(e) => setNotasProdId(e.target.value)}
                >
                  <option value="">Todos os produtores</option>
                  {produtoresState.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Roça (opcional)">
                <select
                  style={inputStyle}
                  value={notasRocaId}
                  onChange={(e) => setNotasRocaId(e.target.value)}
                >
                  <option value="">Todas as roças</option>
                  {rocas.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Produto (opcional)">
                <select
                  style={inputStyle}
                  value={notasProdutoId}
                  onChange={(e) => setNotasProdutoId(e.target.value)}
                >
                  <option value="">Todos os produtos</option>
                  {produtosState.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <div className="grid-2" style={{ marginBottom: 16 }}>
              <FormField label="Data inicial">
                <input
                  type="date"
                  style={inputStyle}
                  value={notasDateI}
                  onChange={(e) => setNotasDateI(e.target.value)}
                />
              </FormField>
              <FormField label="Data final">
                <input
                  type="date"
                  style={inputStyle}
                  value={notasDateF}
                  onChange={(e) => setNotasDateF(e.target.value)}
                />
              </FormField>
            </div>
            <div
              style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}
            >
              <button
                onClick={gerarRelatorioGeral}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                ⬇ Baixar PDF
              </button>
              <button
                onClick={gerarRelatorioGeral}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                🖨 Imprimir
              </button>
            </div>
          </div>

          {/* Meeiros */}
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              padding: "20px 24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 6,
              }}
            >
              <FontAwesomeIcon
                icon={faFileLines}
                style={{ fontSize: 18, color: BLUE }}
              />
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: NAVY,
                  margin: 0,
                }}
              >
                Relatório de lançamentos de meeiros
              </h3>
            </div>
            <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 18px" }}>
              Gera o relatório por meeiro selecionado com os lançamentos do
              período e permite exportar em PDF.
            </p>
            <div className="grid-3" style={{ marginBottom: 16 }}>
              <FormField label="Meeiro">
                <select
                  style={inputStyle}
                  value={meeiroRelId}
                  onChange={(e) => setMeeiroRelId(e.target.value)}
                >
                  <option value="">Todos os meeiros</option>
                  {parceirosState.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Data inicial">
                <input
                  type="date"
                  style={inputStyle}
                  value={meeiroRelDateI}
                  onChange={(e) => setMeeiroRelDateI(e.target.value)}
                />
              </FormField>
              <FormField label="Data final">
                <input
                  type="date"
                  style={inputStyle}
                  value={meeiroRelDateF}
                  onChange={(e) => setMeeiroRelDateF(e.target.value)}
                />
              </FormField>
            </div>
            <div
              style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}
            >
              <button
                onClick={() => gerarRelatorioMeeiro()}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                ⬇ Baixar PDF
              </button>
              <button
                onClick={() => gerarRelatorioMeeiro()}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                🖨 Imprimir
              </button>
            </div>
          </div>

          {/* Repasse ao parceiro */}
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              padding: "20px 24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 6,
              }}
            >
              <FontAwesomeIcon
                icon={faFileLines}
                style={{ fontSize: 18, color: BLUE }}
              />
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: NAVY,
                  margin: 0,
                }}
              >
                Relatório de repasse ao parceiro
              </h3>
            </div>
            <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 18px" }}>
              Sem meeiro e sem datas: PDF em lista consolidada. Com um meeiro e
              período: repasse ao parceiro detalhado.
            </p>
            <div className="grid-3" style={{ marginBottom: 12 }}>
              <FormField label="Meeiro">
                <select
                  style={inputStyle}
                  value={repParcId}
                  onChange={(e) => setRepParcId(e.target.value)}
                >
                  <option value="">Todos os meeiros</option>
                  {parceirosState.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Data inicial">
                <input
                  type="date"
                  style={inputStyle}
                  value={repDateI}
                  onChange={(e) => setRepDateI(e.target.value)}
                />
              </FormField>
              <FormField label="Data final">
                <input
                  type="date"
                  style={inputStyle}
                  value={repDateF}
                  onChange={(e) => setRepDateF(e.target.value)}
                />
              </FormField>
            </div>
            <div style={{ marginBottom: 16 }}>
              <FormField label="Roças (opcional)">
                <select
                  style={inputStyle}
                  value={repRocaId}
                  onChange={(e) => setRepRocaId(e.target.value)}
                >
                  <option value="">Todas as roças</option>
                  {rocas.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <button
                onClick={gerarRelatorioRepasse}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                ⬇ Baixar PDF
              </button>
              <button
                onClick={gerarRelatorioRepasse}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                🖨 Imprimir
              </button>
              <button
                onClick={gerarRelatorioRepasse}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                ⬇ Repasses ao parceiro (1 PDF)
              </button>
              <button
                onClick={gerarRelatorioRepasse}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                🖨 Imprimir repasses ao parceiro
              </button>
            </div>
          </div>

          {/* Empréstimos */}
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 1px 4px rgba(0,0,0,0.07)",
              padding: "20px 24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 6,
              }}
            >
              <FontAwesomeIcon
                icon={faFileLines}
                style={{ fontSize: 18, color: BLUE }}
              />
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: NAVY,
                  margin: 0,
                }}
              >
                Relatório de empréstimos de meeiros
              </h3>
            </div>
            <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 18px" }}>
              Exibe os meeiros que pediram empréstimo com data e valor,
              permitindo exportar em PDF.
            </p>
            <div className="grid-3" style={{ marginBottom: 16 }}>
              <FormField label="Data inicial">
                <input
                  type="date"
                  style={inputStyle}
                  value={empDateI}
                  onChange={(e) => setEmpDateI(e.target.value)}
                />
              </FormField>
              <FormField label="Data final">
                <input
                  type="date"
                  style={inputStyle}
                  value={empDateF}
                  onChange={(e) => setEmpDateF(e.target.value)}
                />
              </FormField>
              <FormField label="Roça (opcional)">
                <select
                  style={inputStyle}
                  value={empRocaId}
                  onChange={(e) => setEmpRocaId(e.target.value)}
                >
                  <option value="">Todas as roças</option>
                  {rocas.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <div
              style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}
            >
              <button
                onClick={gerarRelatorioEmprestimos}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                ⬇ Baixar PDF
              </button>
              <button
                onClick={gerarRelatorioEmprestimos}
                style={{
                  background: "#fff",
                  color: "#374151",
                  border: "1.5px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                🖨 Imprimir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DROPDOWN AÇÕES MEEIRO */}
      {pagarMenuId && (
        <>
          <div
            onClick={() => setPagarMenuId(null)}
            style={{ position: "fixed", inset: 0, zIndex: 49 }}
          />
          <div
            style={{
              position: "fixed",
              top: pagarMenuPos.top,
              right: pagarMenuPos.right,
              background: "#fff",
              border: "1px solid #e5e7eb",
              borderRadius: 8,
              boxShadow: "0 4px 16px rgba(0,0,0,0.14)",
              zIndex: 50,
              minWidth: 140,
              overflow: "hidden",
            }}
          >
            {(() => {
              const item = pagamentosMeeiros.find((m) => m.id === pagarMenuId);
              if (!item) return null;
              return (
                <>
                  <button
                    onClick={() => {
                      setPagarMenuId(null);
                      openFecharMeeiro(item);
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "10px 16px",
                      fontSize: 13,
                      color: "#374151",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      borderBottom: "1px solid #f3f4f6",
                    }}
                  >
                    ✏️ Editar Fechamento
                  </button>
                  <button
                    onClick={() => {
                      setPagarMenuId(null);
                      window.open(`/imprimir/meeiro/${pagarMenuId}`, "_blank");
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "10px 16px",
                      fontSize: 13,
                      color: "#374151",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      borderBottom: "1px solid #f3f4f6",
                    }}
                  >
                    📄 PDF
                  </button>
                  <button
                    onClick={() => {
                      setPagarMenuId(null);
                      setPagarModal(item);
                      setPagarFormaPag("PIX");
                      setPagarConta("");
                      setPagarData(hojeISO());
                      setPagarObs("");
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "10px 16px",
                      fontSize: 13,
                      color: "#374151",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    💰 Pagar
                  </button>
                </>
              );
            })()}
          </div>
        </>
      )}

      {/* DROPDOWN AÇÕES FECHAMENTO */}
      {fechMenuId && (
        <>
          <div
            onClick={() => setFechMenuId(null)}
            style={{ position: "fixed", inset: 0, zIndex: 299 }}
          />
          <div
            style={{
              position: "fixed",
              top: fechMenuPos.top,
              right: fechMenuPos.right,
              background: "#fff",
              border: "1px solid #e5e7eb",
              borderRadius: 8,
              boxShadow: "0 4px 16px rgba(0,0,0,0.14)",
              zIndex: 300,
              minWidth: 140,
              overflow: "hidden",
            }}
          >
            {(() => {
              const f = fechamentosState.find((x) => x.id === fechMenuId);
              if (!f) return null;
              return (
                <>
                  <button
                    onClick={async () => {
                      setFechMenuId(null);
                      setEditFechError('');
                      setEditFechForm({
                        dataInicio: f.dataInicio.slice(0, 10),
                        dataFim: f.dataFim.slice(0, 10),
                        dataPagamento: f.dataPagamento.slice(0, 10),
                        valorBruto: f.valorBruto != null ? String(f.valorBruto) : '',
                        valorPago: f.valorPago != null ? String(f.valorPago) : '',
                        combustivel: String(f.combustivel),
                        bandejaEmbalagem: String(f.bandejaEmbalagem),
                        valesDinheiro: String(f.valesDinheiro),
                        creditos: String(f.creditos),
                        debitosAnteriores: String(f.debitosAnteriores),
                      });
                      setEditFechColheitas([]);
                      setEditFechPrecos({});
                      setEditFechValesAbertos(0);
                      setEditFechTarget(f);
                      try {
                        const res = await fetch(`/api/fechamento/${f.id}`);
                        if (res.ok) {
                          const data = await res.json();
                          setEditFechColheitas((data.colheitas ?? []).map(paraEditar));
                          const valesAbertos = (data.vales ?? []).filter((v: { status: string }) => v.status === 'ABERTO').reduce((s: number, v: { valor: number }) => s + Number(v.valor), 0);
                          setEditFechValesAbertos(valesAbertos);
                        }
                      } catch { /* ignore */ }
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "10px 16px",
                      fontSize: 13,
                      color: "#374151",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      borderBottom: "1px solid #f3f4f6",
                    }}
                  >
                    ✏️ Editar
                  </button>
                  <button
                    onClick={() => {
                      setFechMenuId(null);
                      window.open(`/imprimir/pagamento/${f.id}`, "_blank");
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "10px 16px",
                      fontSize: 13,
                      color: "#374151",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      borderBottom: "1px solid #f3f4f6",
                    }}
                  >
                    📄 PDF
                  </button>
                  <button
                    onClick={() => {
                      setFechMenuId(null);
                      const prod = produtoresState.find(
                        (p) => p.id === f.produtorId,
                      );
                      if (!prod) return;
                      const inicio = new Date(f.dataInicio);
                      const fim = new Date(f.dataFim);
                      const colheitasPeriodo = colheitas.filter(
                        (c) =>
                          c.produtorId === f.produtorId &&
                          new Date(c.data) >= inicio &&
                          new Date(c.data) <= fim,
                      );
                      const valesAbertos = valesState
                        .filter(
                          (v) =>
                            v.produtorId === f.produtorId &&
                            v.status === "ABERTO",
                        )
                        .reduce((s, v) => s + v.valor, 0);
                      const abatimEmprestimo = valesState
                        .filter((v) => v.fechamentoId === f.id)
                        .reduce((s, v) => s + v.valor, 0);
                      setRelatorioPreview(
                        buildRelatorioProdutor(
                          prod,
                          colheitasPeriodo,
                          {
                            combustivel: f.combustivel,
                            bandejaEmbalagem: f.bandejaEmbalagem,
                            valesDinheiro: f.valesDinheiro,
                            creditos: f.creditos,
                            debitosAnteriores: f.debitosAnteriores,
                          },
                          valesAbertos,
                          abatimEmprestimo,
                          `${fmtDate(f.dataInicio)} a ${fmtDate(f.dataFim)} — Pagamento em ${fmtDate(f.dataPagamento)}`,
                        ),
                      );
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "10px 16px",
                      fontSize: 13,
                      color: "#374151",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      borderBottom: "1px solid #f3f4f6",
                    }}
                  >
                    📊 Ver relatório
                  </button>
                  {f.status === "PENDENTE" && (
                    <button
                      onClick={async () => {
                        setFechMenuId(null);
                        try {
                          const res = await fetch(`/api/fechamento/${f.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ status: "PAGO" }),
                          });
                          if (!res.ok) throw new Error();
                          setFechamentosState((prev) =>
                            prev.map((x) =>
                              x.id === f.id ? { ...x, status: "PAGO" } : x,
                            ),
                          );
                          toast.success("Marcado como pago");
                        } catch {
                          toast.error("Erro ao atualizar");
                        }
                      }}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        padding: "10px 16px",
                        fontSize: 13,
                        color: GREEN,
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontWeight: 600,
                        borderBottom: "1px solid #f3f4f6",
                      }}
                    >
                      ✅ Marcar pago
                    </button>
                  )}
                  {f.status === "PENDENTE" && (
                    <button
                      onClick={() => {
                        setFechMenuId(null);
                        setDeleteFechTarget(f);
                      }}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        padding: "10px 16px",
                        fontSize: 13,
                        color: PINK,
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                      }}
                    >
                      🗑️ Excluir
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        </>
      )}

      {/* MODAL EDITAR FECHAMENTO (PRODUTOR) */}
      {editFechTarget && (
        <>
          {/* Acima dos menus "⋮" (299/300). Um menu suspenso é uma camada
              transparente de tela cheia: enquanto ele estiver montado e acima
              do modal, todo clique — campo e botão — morre nele, e o modal
              parece travado mesmo aparecendo normal. */}
          <div onClick={() => setEditFechTarget(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 310 }} />
          <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', background: '#fff', borderRadius: 14, padding: 28, zIndex: 320, width: '95%', maxWidth: 700, boxShadow: '0 8px 40px rgba(0,0,0,0.18)', maxHeight: '92vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, color: NAVY, margin: 0 }}>Editar Fechamento — {editFechTarget.produtorNome}</h2>
              <button onClick={() => setEditFechTarget(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 18 }}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Datas */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <FormField label="Data início *">
                  <input type="date" style={inputStyle} value={editFechForm.dataInicio} onChange={e => setEditFechForm(f => ({ ...f, dataInicio: e.target.value }))} />
                </FormField>
                <FormField label="Data fim *">
                  <input type="date" style={inputStyle} value={editFechForm.dataFim} onChange={e => setEditFechForm(f => ({ ...f, dataFim: e.target.value }))} />
                </FormField>
                <FormField label="Data pagamento *">
                  <input type="date" style={inputStyle} value={editFechForm.dataPagamento} onChange={e => setEditFechForm(f => ({ ...f, dataPagamento: e.target.value }))} />
                </FormField>
              </div>

              {/* Colheitas */}
              {editFechColheitas.length > 0 && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: NAVY, marginBottom: 8 }}>Lançamentos</div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ background: NAVY, color: '#fff' }}>
                          <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600 }}>Data</th>
                          <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600 }}>Produto</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>Qtd.</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>Preço</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editFechColheitas.map((c, i) => (
                          <tr key={c.id} style={{ background: i % 2 === 0 ? '#f9fafb' : '#fff' }}>
                            <td style={{ padding: '4px 6px' }}>
                              <input type="date" value={c.data} onChange={e => setEditFechColheitas(prev => prev.map((x, j) => j === i ? { ...x, data: e.target.value } : x))} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, width: 130 }} />
                            </td>
                            <td style={{ padding: '4px 6px' }}>
                              <select value={c.produtoId} onChange={e => { const p = produtosState.find(x => x.id === e.target.value); setEditFechColheitas(prev => prev.map((x, j) => j === i ? { ...x, produtoId: e.target.value, produtoNome: p?.nome ?? x.produtoNome } : x)); }} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, minWidth: 120 }}>
                                {produtosState.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                              </select>
                            </td>
                            <td style={{ padding: '4px 6px' }}>
                              <input type="number" min="0" step="1" value={c.quantidadeTotal} onChange={e => setEditFechColheitas(prev => prev.map((x, j) => j === i ? { ...x, quantidadeTotal: parseFloat(e.target.value) || 0 } : x))} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, width: 70, textAlign: 'right' }} />
                            </td>
                            <td style={{ padding: '4px 6px' }}>
                              <input type="number" min="0" step="0.01" value={c.preco} onChange={e => setEditFechColheitas(prev => prev.map((x, j) => j === i ? { ...x, preco: parseFloat(e.target.value) || 0 } : x))} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, width: 80, textAlign: 'right' }} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Totais */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <FormField label="Valor Repasse (R$)">
                  <input type="number" min="0" step="0.01" placeholder="Calculado" style={inputStyle} value={editFechForm.valorBruto} onChange={e => setEditFechForm(f => ({ ...f, valorBruto: e.target.value }))} />
                </FormField>
                <FormField label="Empr. em aberto (R$)">
                  <input type="number" readOnly style={{ ...inputStyle, background: '#f9fafb', color: '#6b7280', cursor: 'not-allowed' }} value={editFechValesAbertos.toFixed(2)} />
                </FormField>
                <FormField label="Valor Recebido (R$)">
                  <input type="number" min="0" step="0.01" placeholder="Calculado" style={inputStyle} value={editFechForm.valorPago} onChange={e => setEditFechForm(f => ({ ...f, valorPago: e.target.value }))} />
                </FormField>
              </div>

              <PrecosFechamento
                colheitas={editFechColheitas}
                valor={editFechPrecos}
                onChange={setEditFechPrecos}
                travado={editFechTarget.status === 'PAGO' ? 'Fechamento já pago: o preço da caixa não muda mais.' : undefined}
              />
              {editFechForm.valorPago !== '' && precosParaEnviar(editFechPrecos).length > 0 && (
                <p style={{ margin: '-6px 0 0', fontSize: 12, color: '#b45309' }}>
                  O &quot;Valor Recebido&quot; foi digitado à mão e vale mais que o cálculo. Apague-o para usar os preços acima.
                </p>
              )}

              {/* Deduções */}
              <div style={{ fontSize: 13, fontWeight: 700, color: NAVY, marginTop: 4, marginBottom: -4 }}>Deduções</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <FormField label="Combustível (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechForm.combustivel} onChange={e => setEditFechForm(f => ({ ...f, combustivel: e.target.value }))} />
                </FormField>
                <FormField label="Bandeja / Embalagem (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechForm.bandejaEmbalagem} onChange={e => setEditFechForm(f => ({ ...f, bandejaEmbalagem: e.target.value }))} />
                </FormField>
                <FormField label="Vales em dinheiro (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechForm.valesDinheiro} onChange={e => setEditFechForm(f => ({ ...f, valesDinheiro: e.target.value }))} />
                </FormField>
                <FormField label="Créditos (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechForm.creditos} onChange={e => setEditFechForm(f => ({ ...f, creditos: e.target.value }))} />
                </FormField>
                <FormField label="Débitos anteriores (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechForm.debitosAnteriores} onChange={e => setEditFechForm(f => ({ ...f, debitosAnteriores: e.target.value }))} />
                </FormField>
              </div>

              {editFechError && <p style={{ color: '#ef4444', fontSize: 13, margin: 0 }}>{editFechError}</p>}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                <button onClick={() => setEditFechTarget(null)} style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid #e5e7eb', background: '#f3f4f6', color: '#374151', fontSize: 14, cursor: 'pointer' }}>
                  Cancelar
                </button>
                <button
                  disabled={savingEditFech}
                  onClick={async () => {
                    if (!editFechForm.dataInicio || !editFechForm.dataFim || !editFechForm.dataPagamento) {
                      setEditFechError('Preencha as datas obrigatórias.');
                      return;
                    }
                    if (temPrecoInvalido(editFechPrecos)) {
                      setEditFechError('Há um preço de caixa inválido. Ele precisa ser maior que zero.');
                      return;
                    }
                    setSavingEditFech(true);
                    setEditFechError('');
                    try {
                      await Promise.all(editFechColheitas.map(c =>
                        fetch(`/api/colheita/${c.id}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ data: c.data, produtoId: c.produtoId, quantidadeTotal: c.quantidadeTotal, preco: c.preco }),
                        })
                      ));
                      const res = await fetch(`/api/fechamento/${editFechTarget.id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          dataInicio: editFechForm.dataInicio,
                          dataFim: editFechForm.dataFim,
                          dataPagamento: editFechForm.dataPagamento,
                          valorBruto: editFechForm.valorBruto !== '' ? parseFloat(editFechForm.valorBruto) : null,
                          valorPago: editFechForm.valorPago !== '' ? parseFloat(editFechForm.valorPago) : null,
                          combustivel: parseFloat(editFechForm.combustivel) || 0,
                          bandejaEmbalagem: parseFloat(editFechForm.bandejaEmbalagem) || 0,
                          valesDinheiro: parseFloat(editFechForm.valesDinheiro) || 0,
                          creditos: parseFloat(editFechForm.creditos) || 0,
                          debitosAnteriores: parseFloat(editFechForm.debitosAnteriores) || 0,
                          precos: precosParaEnviar(editFechPrecos),
                        }),
                      });
                      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Erro ao salvar. Tente novamente.');
                      const saved = await res.json();
                      setFechamentosState(prev => prev.map(f => f.id === saved.id ? {
                        ...f,
                        dataInicio: saved.dataInicio,
                        dataFim: saved.dataFim,
                        dataPagamento: saved.dataPagamento,
                        valorBruto: saved.valorBruto != null ? Number(saved.valorBruto) : null,
                        valorPago: saved.valorPago != null ? Number(saved.valorPago) : null,
                        combustivel: Number(saved.combustivel),
                        bandejaEmbalagem: Number(saved.bandejaEmbalagem),
                        valesDinheiro: Number(saved.valesDinheiro),
                        creditos: Number(saved.creditos),
                        debitosAnteriores: Number(saved.debitosAnteriores),
                      } : f));
                      router.refresh();
                      setEditFechTarget(null);
                    } catch (e) {
                      setEditFechError(e instanceof Error && e.message ? e.message : 'Erro ao salvar. Tente novamente.');
                    } finally {
                      setSavingEditFech(false);
                    }
                  }}
                  style={{ padding: '8px 22px', borderRadius: 8, border: 'none', background: NAVY, color: '#fff', fontSize: 14, fontWeight: 600, cursor: savingEditFech ? 'wait' : 'pointer', opacity: savingEditFech ? 0.7 : 1 }}
                >
                  {savingEditFech ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* MODAL EDITAR FECHAMENTO MEEIRO */}
      {editFechMeeiroTarget && (
        <>
          {/* Abre por cima do modal "Fechar Pagamento" e também dos menus "⋮"
              (299/300) — pelo mesmo motivo do modal de fechamento do produtor. */}
          <div onClick={() => setEditFechMeeiroTarget(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 330 }} />
          <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', background: '#fff', borderRadius: 14, padding: 28, zIndex: 340, width: '95%', maxWidth: 700, boxShadow: '0 8px 40px rgba(0,0,0,0.18)', maxHeight: '92vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, color: NAVY, margin: 0 }}>Editar Fechamento Meeiro</h2>
              <button onClick={() => setEditFechMeeiroTarget(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 18 }}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Datas */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <FormField label="Data início *">
                  <input type="date" style={inputStyle} value={editFechMeeiroForm.dataInicio} onChange={e => setEditFechMeeiroForm(f => ({ ...f, dataInicio: e.target.value }))} />
                </FormField>
                <FormField label="Data fim *">
                  <input type="date" style={inputStyle} value={editFechMeeiroForm.dataFim} onChange={e => setEditFechMeeiroForm(f => ({ ...f, dataFim: e.target.value }))} />
                </FormField>
                <FormField label="Data pagamento *">
                  <input type="date" style={inputStyle} value={editFechMeeiroForm.dataPagamento} onChange={e => setEditFechMeeiroForm(f => ({ ...f, dataPagamento: e.target.value }))} />
                </FormField>
              </div>

              {/* Colheitas */}
              {editFechMeeiroColheitas.length > 0 && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: NAVY, marginBottom: 8 }}>Lançamentos</div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ background: NAVY, color: '#fff' }}>
                          <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600 }}>Data</th>
                          <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600 }}>Produto</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>Qtd.</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>Preço</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editFechMeeiroColheitas.map((c, i) => (
                          <tr key={c.id} style={{ background: i % 2 === 0 ? '#f9fafb' : '#fff' }}>
                            <td style={{ padding: '4px 6px' }}>
                              <input type="date" value={c.data} onChange={e => setEditFechMeeiroColheitas(prev => prev.map((x, j) => j === i ? { ...x, data: e.target.value } : x))} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, width: 130 }} />
                            </td>
                            <td style={{ padding: '4px 6px' }}>
                              <select value={c.produtoId} onChange={e => { const p = produtosState.find(x => x.id === e.target.value); setEditFechMeeiroColheitas(prev => prev.map((x, j) => j === i ? { ...x, produtoId: e.target.value, produtoNome: p?.nome ?? x.produtoNome } : x)); }} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, minWidth: 120 }}>
                                {produtosState.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                              </select>
                            </td>
                            <td style={{ padding: '4px 6px' }}>
                              <input type="number" min="0" step="1" value={c.quantidadeTotal} onChange={e => setEditFechMeeiroColheitas(prev => prev.map((x, j) => j === i ? { ...x, quantidadeTotal: parseFloat(e.target.value) || 0 } : x))} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, width: 70, textAlign: 'right' }} />
                            </td>
                            <td style={{ padding: '4px 6px' }}>
                              <input type="number" min="0" step="0.01" value={c.preco} onChange={e => setEditFechMeeiroColheitas(prev => prev.map((x, j) => j === i ? { ...x, preco: parseFloat(e.target.value) || 0 } : x))} style={{ ...inputStyle, padding: '3px 6px', fontSize: 12, width: 80, textAlign: 'right' }} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Totais */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <FormField label="Valor Repasse (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.valorBruto} onChange={e => setEditFechMeeiroForm(f => ({ ...f, valorBruto: e.target.value }))} />
                </FormField>
                <FormField label="Empr. em aberto (R$)">
                  <input type="number" readOnly style={{ ...inputStyle, background: '#f9fafb', color: '#6b7280', cursor: 'not-allowed' }} value={editFechMeeiroValesAbertos.toFixed(2)} />
                </FormField>
                <FormField label="Valor Recebido (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.valorPago} onChange={e => setEditFechMeeiroForm(f => ({ ...f, valorPago: e.target.value }))} />
                </FormField>
              </div>

              <PrecosFechamento
                colheitas={editFechMeeiroColheitas}
                lados={['meeiro']}
                valor={editFechMeeiroPrecos}
                onChange={(novo) => {
                  // O valor deste fechamento é gravado: acompanha a diferença do preço.
                  const bruto = (p: PrecosEditados) => brutoDoMeeiro(comPrecosEditados(editFechMeeiroColheitas, p));
                  const delta = bruto(novo) - bruto(editFechMeeiroPrecos);
                  const somar = (v: string) => String(Math.max(0, Math.round(((parseFloat(v) || 0) + delta) * 100) / 100));
                  setEditFechMeeiroPrecos(novo);
                  if (delta !== 0) setEditFechMeeiroForm(f => ({ ...f, valorBruto: somar(f.valorBruto), valorPago: somar(f.valorPago) }));
                }}
                travado={editFechMeeiroTarget.status === 'PAGO' ? 'Fechamento já pago: o preço da caixa não muda mais.' : undefined}
              />

              {/* Deduções */}
              <div style={{ fontSize: 13, fontWeight: 700, color: NAVY, marginTop: 4, marginBottom: -4 }}>Deduções</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <FormField label="Combustível (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.combustivel} onChange={e => setEditFechMeeiroForm(f => ({ ...f, combustivel: e.target.value }))} />
                </FormField>
                <FormField label="Bandeja / Embalagem (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.bandejaEmbalagem} onChange={e => setEditFechMeeiroForm(f => ({ ...f, bandejaEmbalagem: e.target.value }))} />
                </FormField>
                <FormField label="Vales em dinheiro (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.valesDinheiro} onChange={e => setEditFechMeeiroForm(f => ({ ...f, valesDinheiro: e.target.value }))} />
                </FormField>
                <FormField label="Créditos (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.creditos} onChange={e => setEditFechMeeiroForm(f => ({ ...f, creditos: e.target.value }))} />
                </FormField>
                <FormField label="Débitos anteriores (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.debitosAnteriores} onChange={e => setEditFechMeeiroForm(f => ({ ...f, debitosAnteriores: e.target.value }))} />
                </FormField>
                <FormField label="Abatim. emprést. (R$)">
                  <input type="number" min="0" step="0.01" style={inputStyle} value={editFechMeeiroForm.valesDeduzidos} onChange={e => setEditFechMeeiroForm(f => ({ ...f, valesDeduzidos: e.target.value }))} />
                </FormField>
              </div>

              {editFechMeeiroError && <p style={{ color: '#ef4444', fontSize: 13, margin: 0 }}>{editFechMeeiroError}</p>}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                <button onClick={() => setEditFechMeeiroTarget(null)} style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid #e5e7eb', background: '#f3f4f6', color: '#374151', fontSize: 14, cursor: 'pointer' }}>
                  Cancelar
                </button>
                <button
                  disabled={savingEditFechMeeiro}
                  onClick={async () => {
                    if (!editFechMeeiroForm.dataInicio || !editFechMeeiroForm.dataFim || !editFechMeeiroForm.dataPagamento) {
                      setEditFechMeeiroError('Preencha as datas obrigatórias.');
                      return;
                    }
                    if (temPrecoInvalido(editFechMeeiroPrecos)) {
                      setEditFechMeeiroError('Há um preço de caixa inválido. Ele precisa ser maior que zero.');
                      return;
                    }
                    setSavingEditFechMeeiro(true);
                    setEditFechMeeiroError('');
                    try {
                      await Promise.all(editFechMeeiroColheitas.map(c =>
                        fetch(`/api/colheita/${c.id}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ data: c.data, produtoId: c.produtoId, quantidadeTotal: c.quantidadeTotal, preco: c.preco }),
                        })
                      ));
                      const res = await fetch(`/api/fechamento-meeiro/${editFechMeeiroTarget.id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          dataInicio: editFechMeeiroForm.dataInicio,
                          dataFim: editFechMeeiroForm.dataFim,
                          dataPagamento: editFechMeeiroForm.dataPagamento,
                          valorBruto: parseFloat(editFechMeeiroForm.valorBruto) || 0,
                          valorPago: parseFloat(editFechMeeiroForm.valorPago) || 0,
                          combustivel: parseFloat(editFechMeeiroForm.combustivel) || 0,
                          bandejaEmbalagem: parseFloat(editFechMeeiroForm.bandejaEmbalagem) || 0,
                          valesDinheiro: parseFloat(editFechMeeiroForm.valesDinheiro) || 0,
                          creditos: parseFloat(editFechMeeiroForm.creditos) || 0,
                          debitosAnteriores: parseFloat(editFechMeeiroForm.debitosAnteriores) || 0,
                          valesDeduzidos: parseFloat(editFechMeeiroForm.valesDeduzidos) || 0,
                          precos: precosParaEnviar(editFechMeeiroPrecos),
                        }),
                      });
                      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Erro ao salvar. Tente novamente.');
                      const saved = await res.json();
                      setFechamentosMeeiroState(prev => prev.map(f => f.id === saved.id ? {
                        ...f,
                        dataInicio: saved.dataInicio,
                        dataFim: saved.dataFim,
                        dataPagamento: saved.dataPagamento,
                        valorBruto: Number(saved.valorBruto),
                        valorPago: Number(saved.valorPago),
                        combustivel: Number(saved.combustivel),
                        bandejaEmbalagem: Number(saved.bandejaEmbalagem),
                        valesDinheiro: Number(saved.valesDinheiro),
                        creditos: Number(saved.creditos),
                        debitosAnteriores: Number(saved.debitosAnteriores),
                        valesDeduzidos: Number(saved.valesDeduzidos),
                      } : f));
                      router.refresh();
                      setEditFechMeeiroTarget(null);
                    } catch (e) {
                      setEditFechMeeiroError(e instanceof Error && e.message ? e.message : 'Erro ao salvar. Tente novamente.');
                    } finally {
                      setSavingEditFechMeeiro(false);
                    }
                  }}
                  style={{ padding: '8px 22px', borderRadius: 8, border: 'none', background: NAVY, color: '#fff', fontSize: 14, fontWeight: 600, cursor: savingEditFechMeeiro ? 'wait' : 'pointer', opacity: savingEditFechMeeiro ? 0.7 : 1 }}
                >
                  {savingEditFechMeeiro ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* MODAL PAGAMENTO MEEIRO */}
      <AnimatePresence>
        {pagarModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setPagarModal(null)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 60,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.96, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 16,
                width: 440,
                maxWidth: "95vw",
                zIndex: 70,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
              }}
            >
              {/* Header com valor em destaque */}
              <div
                style={{
                  padding: "24px 24px 20px",
                  borderBottom: "1px solid #f3f4f6",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#9ca3af",
                        textTransform: "uppercase",
                        letterSpacing: 0.5,
                        marginBottom: 2,
                      }}
                    >
                      Pagamento para
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: NAVY }}>
                      {pagarModal.nome}
                    </div>
                  </div>
                  <button
                    onClick={() => setPagarModal(null)}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "#9ca3af",
                      padding: 4,
                    }}
                  >
                    <FontAwesomeIcon icon={faXmark} style={{ fontSize: 18 }} />
                  </button>
                </div>

                {/* Valor + PIX */}
                <div
                  style={{
                    marginTop: 16,
                    background: "#f0fdf4",
                    border: "1.5px solid #bbf7d0",
                    borderRadius: 12,
                    padding: "14px 16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "#059669",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        marginBottom: 2,
                      }}
                    >
                      Valor a pagar
                    </div>
                    <div
                      style={{ fontSize: 26, fontWeight: 800, color: GREEN }}
                    >
                      {fmtCurrency(pagarModal.valorFinal)}
                    </div>
                  </div>
                  {pagarModal.chavePix && (
                    <div style={{ textAlign: "right" }}>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#6b7280",
                          marginBottom: 4,
                        }}
                      >
                        Chave PIX
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          color: NAVY,
                          fontWeight: 500,
                          marginBottom: 4,
                        }}
                      >
                        {pagarModal.chavePix}
                      </div>
                      <button
                        onClick={() =>
                          navigator.clipboard.writeText(pagarModal.chavePix!)
                        }
                        style={{
                          background: NAVY,
                          color: "#fff",
                          border: "none",
                          borderRadius: 6,
                          padding: "4px 10px",
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        📋 Copiar PIX
                      </button>
                    </div>
                  )}
                </div>

                {/* Detalhes se houver deduções */}
                {(pagarModal.emprestimo > 0 ||
                  pagarModal.descEmprestimo > 0) && (
                  <div
                    style={{
                      marginTop: 8,
                      fontSize: 12,
                      color: "#6b7280",
                      display: "flex",
                      gap: 16,
                    }}
                  >
                    {pagarModal.emprestimo > 0 && (
                      <span>
                        Empréstimo:{" "}
                        <strong style={{ color: ORANGE }}>
                          {fmtCurrency(pagarModal.emprestimo)}
                        </strong>
                      </span>
                    )}
                    {pagarModal.descEmprestimo > 0 && (
                      <span>
                        Desc. embalagem:{" "}
                        <strong style={{ color: PINK }}>
                          - {fmtCurrency(pagarModal.descEmprestimo)}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Formulário compacto */}
              <div
                style={{
                  padding: "20px 24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div className="grid-2">
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: NAVY,
                        marginBottom: 5,
                      }}
                    >
                      Forma de pagamento
                    </div>
                    <select
                      value={pagarFormaPag}
                      onChange={(e) => setPagarFormaPag(e.target.value)}
                      style={{ ...inputStyle, fontSize: 13 }}
                    >
                      {[
                        "PIX",
                        "Dinheiro",
                        "Transferência",
                        "Cheque",
                        "Outro",
                      ].map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: NAVY,
                        marginBottom: 5,
                      }}
                    >
                      Data
                    </div>
                    <input
                      type="date"
                      value={pagarData}
                      onChange={(e) => setPagarData(e.target.value)}
                      style={{ ...inputStyle, fontSize: 13 }}
                    />
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: NAVY,
                      marginBottom: 5,
                    }}
                  >
                    Conta / Caixa{" "}
                    <span style={{ color: "#9ca3af", fontWeight: 400 }}>
                      (opcional)
                    </span>
                  </div>
                  <input
                    value={pagarConta}
                    onChange={(e) => setPagarConta(e.target.value)}
                    placeholder="Ex: Caixa Geral"
                    style={{ ...inputStyle, fontSize: 13 }}
                  />
                </div>

                <div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: NAVY,
                      marginBottom: 5,
                    }}
                  >
                    Observação{" "}
                    <span style={{ color: "#9ca3af", fontWeight: 400 }}>
                      (opcional)
                    </span>
                  </div>
                  <textarea
                    value={pagarObs}
                    onChange={(e) => setPagarObs(e.target.value)}
                    placeholder="Observação"
                    rows={2}
                    style={{
                      ...inputStyle,
                      resize: "none",
                      fontFamily: "inherit",
                      fontSize: 13,
                    }}
                  />
                </div>
              </div>

              {/* Footer */}
              <div
                style={{
                  padding: "0 24px 24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <motion.button
                  onClick={async () => {
                    const p = pagarModal;
                    try {
                      // 1) Fechamentos já feitos e ainda pendentes: o pagamento é
                      //    deles — muda o status para PAGO, sem lançar nada à parte.
                      const pendIds = p.pendentesIds ?? [];
                      for (const fid of pendIds) {
                        const r = await fetch(`/api/fechamento-meeiro/${fid}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ status: "PAGO" }),
                        });
                        if (!r.ok) throw new Error();
                      }
                      if (pendIds.length > 0) {
                        setFechamentosMeeiroState((prev) =>
                          prev.map((f) =>
                            pendIds.includes(f.id) ? { ...f, status: "PAGO" } : f,
                          ),
                        );
                      }
                      // 2) O que sobra é colheita sem fechamento: vira
                      //    ADIANTAMENTO, abatido no próximo fechamento. O meeiro
                      //    continua "Em aberto" até esse fechamento ser feito.
                      const resto = Math.max(
                        0,
                        p.valorFinal - (pendIds.length > 0 ? p.valorPendentes ?? 0 : 0),
                      );
                      if (resto > 0.004) {
                        const res = await fetch("/api/pagamento-meeiro", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            parceiroId: p.id,
                            valor: Math.round(resto * 100) / 100,
                            formaPag: pagarFormaPag,
                            conta: pagarConta,
                            dataPag: pagarData,
                            observacao: pagarObs,
                          }),
                        });
                        if (!res.ok) throw new Error();
                        const novo: PagamentoMeeiroRecord = await res.json();
                        setPagamentosState((prev) => [novo, ...prev]);
                      }
                      gerarComprovante(p);
                      setPagarModal(null);
                      toast.success(
                        "Pagamento registrado",
                        resto > 0.004
                          ? `${p.nome}: ${fmtCurrency(resto)} como adiantamento — será abatido no próximo fechamento`
                          : `${p.nome}: fechamento marcado como pago`,
                      );
                    } catch {
                      toast.error("Erro ao registrar pagamento");
                    }
                  }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  style={{
                    width: "100%",
                    padding: "12px",
                    background: GREEN,
                    border: "none",
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 700,
                    color: "#fff",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Confirmar pagamento de {fmtCurrency(pagarModal.valorFinal)}
                </motion.button>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => setPagarModal(null)}
                    style={{
                      flex: 1,
                      padding: "9px",
                      background: "#fff",
                      border: "1.5px solid #e5e7eb",
                      borderRadius: 10,
                      fontSize: 13,
                      fontWeight: 500,
                      color: "#374151",
                      cursor: "pointer",
                    }}
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() =>
                      gerarRelatorioMeeiro(pagarModal.id, pagarModal.nome)
                    }
                    style={{
                      flex: 1,
                      padding: "9px",
                      background: "#fff8ed",
                      border: "1.5px solid #fed7aa",
                      borderRadius: 10,
                      fontSize: 13,
                      fontWeight: 500,
                      color: "#92400e",
                      cursor: "pointer",
                    }}
                  >
                    📄 Só relatório
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* MODAL FECHAR PAGAMENTO DE MEEIRO */}
      <AnimatePresence>
        {fecharMeeiroModal &&
          (() => {
            const meeiro = fecharMeeiroModal;
            const percentualMeeiro =
              parceirosState.find((p) => p.id === meeiro.id)?.percentual ?? 0;
            const valesAbertosMeeiro = valesState.filter(
              (v) => v.parceiroId === meeiro.id && v.status === "ABERTO",
            );
            const valesDeduzidos = valesAbertosMeeiro
              .filter((v) => fecharValesSelecionados.includes(v.id))
              .reduce((s, v) => s + v.valor, 0);
            // Pagamentos avulsos já feitos e ainda não absorvidos por nenhum
            // fechamento — o usuário marca quais devem ser abatidos do valor a
            // pagar (pagamentos de outras transações ficam de fora).
            const pagosAbsorviveis = pagamentosState.filter(
              (p) =>
                p.parceiroId === meeiro.id &&
                p.status === "CONFIRMADO" &&
                !p.fechamentoMeeiroId,
            );
            const pagosAnteriores = pagosAbsorviveis
              .filter((p) => fecharPagosSelecionados.includes(p.id))
              .reduce((s, p) => s + p.valor, 0);
            const dedManualTotal =
              (parseFloat(fecharDedForm.combustivel) || 0) +
              (parseFloat(fecharDedForm.bandejaEmbalagem) || 0) +
              (parseFloat(fecharDedForm.valesDinheiro) || 0) +
              (parseFloat(fecharDedForm.creditos) || 0) +
              (parseFloat(fecharDedForm.debitosAnteriores) || 0);
            // Os valores digitados em "ajustar" são o custo total do período (ex: embalagem
            // de todas as caixas); o meeiro só paga a fatia proporcional ao seu percentual,
            // nunca o valor cheio.
            const dedManual = dedManualTotal * (percentualMeeiro / 100);
            // Colheitas do período e o bruto já com o preço da caixa acertado aqui.
            const colheitasFechar = colheitas.filter(
              (c) =>
                c.parceiroId === meeiro.id &&
                c.data.slice(0, 10) >= fecharDataInicio &&
                c.data.slice(0, 10) <= fecharDataFim,
            );
            const brutoAcertado =
              Object.keys(fecharPrecos).length > 0
                ? brutoDoMeeiro(comPrecosEditados(colheitasFechar, fecharPrecos))
                : fecharBruto;
            const valorPago = Math.max(
              0,
              brutoAcertado - dedManual - valesDeduzidos - pagosAnteriores,
            );
            const historico = fechamentosMeeiroState.filter(
              (f) => f.parceiroId === meeiro.id,
            );

            async function handleCriarFechamentoMeeiro() {
              if (!fecharDataInicio || !fecharDataFim || fecharDatasAdicionais.length === 0) {
                setFecharMeeiroError("Selecione ao menos um dia de colheita");
                return;
              }
              if (diasJaPagosNoPeriodoMeeiro.length > 0) {
                setFecharMeeiroError(
                  `O período inclui colheita já paga em ${diasJaPagosNoPeriodoMeeiro.map((d) => fmtDate(d)).join(", ")}. Ajuste as datas.`,
                );
                return;
              }
              const foraMeeiro = [...diasAbertosMeeiro]
                .filter((ds) => ds < fecharDataInicio || ds > fecharDataFim)
                .sort();
              if (
                foraMeeiro.length > 0 &&
                !window.confirm(
                  `Os lançamentos de ${foraMeeiro.map((d) => fmtDate(d)).join(", ")} ficam FORA deste fechamento e continuam em aberto. Salvar mesmo assim?`,
                )
              ) {
                return;
              }
              if (temPrecoInvalido(fecharPrecos)) {
                setFecharMeeiroError("Há um preço de caixa inválido. Ele precisa ser maior que zero.");
                return;
              }
              setSavingFecharMeeiro(true);
              setFecharMeeiroError("");
              try {
                const res = await fetch("/api/fechamento-meeiro", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    parceiroId: meeiro.id,
                    dataInicio: fecharDataInicio,
                    dataFim: fecharDataFim,
                    dataPagamento: fecharDataPagamento,
                    datasAdicionais: fecharDatasAdicionais,
                    valorBruto: brutoAcertado,
                    precos: precosParaEnviar(fecharPrecos),
                    combustivel:
                      (parseFloat(fecharDedForm.combustivel) || 0) *
                      (percentualMeeiro / 100),
                    bandejaEmbalagem:
                      (parseFloat(fecharDedForm.bandejaEmbalagem) || 0) *
                      (percentualMeeiro / 100),
                    valesDinheiro:
                      (parseFloat(fecharDedForm.valesDinheiro) || 0) *
                      (percentualMeeiro / 100),
                    creditos:
                      (parseFloat(fecharDedForm.creditos) || 0) *
                      (percentualMeeiro / 100),
                    debitosAnteriores:
                      (parseFloat(fecharDedForm.debitosAnteriores) || 0) *
                      (percentualMeeiro / 100),
                    valeIds: fecharValesSelecionados,
                    pagamentoIds: fecharPagosSelecionados,
                  }),
                });
                if (!res.ok) {
                  const err = await res.json().catch(() => ({}));
                  setFecharMeeiroError(err?.error ?? "Erro ao salvar");
                  return;
                }
                const saved = await res.json();
                const record: FechamentoMeeiroRecord = {
                  id: saved.id,
                  parceiroId: saved.parceiroId,
                  dataInicio: saved.dataInicio,
                  dataFim: saved.dataFim,
                  dataPagamento: saved.dataPagamento,
                  valorBruto: saved.valorBruto,
                  combustivel: saved.combustivel,
                  bandejaEmbalagem: saved.bandejaEmbalagem,
                  valesDinheiro: saved.valesDinheiro,
                  creditos: saved.creditos,
                  debitosAnteriores: saved.debitosAnteriores,
                  valesDeduzidos: saved.valesDeduzidos,
                  valorPago: saved.valorPago,
                  status: saved.status,
                  observacao: saved.observacao,
                  createdAt: saved.createdAt,
                };
                setFechamentosMeeiroState((prev) => [record, ...prev]);
                if (fecharValesSelecionados.length > 0) {
                  setValesState((prev) =>
                    prev.map((v) =>
                      fecharValesSelecionados.includes(v.id)
                        ? {
                            ...v,
                            status: "DESCONTADO",
                            fechamentoMeeiroId: saved.id,
                          }
                        : v,
                    ),
                  );
                }
                if (fecharPagosSelecionados.length > 0) {
                  const absorvidos = fecharPagosSelecionados;
                  setPagamentosState((prev) =>
                    prev.map((p) =>
                      absorvidos.includes(p.id)
                        ? {
                            ...p,
                            status: "DESCONTADO",
                            fechamentoMeeiroId: saved.id,
                          }
                        : p,
                    ),
                  );
                }
                setFecharValesSelecionados([]);
                setFecharPagosSelecionados([]);
                if (precosParaEnviar(fecharPrecos).length > 0) router.refresh();
                setFecharPrecos({});
                toast.success("Fechamento criado", meeiro.nome);
                window.open(`/imprimir/fechamento-meeiro/${saved.id}`, "_blank");
              } catch {
                setFecharMeeiroError("Erro ao salvar");
              } finally {
                setSavingFecharMeeiro(false);
              }
            }

            async function handleMarcarPagoMeeiro(id: string) {
              setConfirmDeleteFechMeeiroId((prev) =>
                prev === id ? null : prev,
              );
              try {
                const res = await fetch(`/api/fechamento-meeiro/${id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ status: "PAGO" }),
                });
                if (!res.ok) throw new Error();
                setFechamentosMeeiroState((prev) =>
                  prev.map((f) =>
                    f.id === id ? { ...f, status: "PAGO" } : f,
                  ),
                );
                toast.success("Marcado como pago");
              } catch {
                toast.error("Erro ao atualizar");
              }
            }

            async function handleDesmarcarPagoMeeiro(id: string) {
              try {
                const res = await fetch(`/api/fechamento-meeiro/${id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ status: "PENDENTE" }),
                });
                if (!res.ok) throw new Error();
                setFechamentosMeeiroState((prev) =>
                  prev.map((f) =>
                    f.id === id ? { ...f, status: "PENDENTE" } : f,
                  ),
                );
                toast.success("Pagamento desmarcado");
              } catch {
                toast.error("Erro ao atualizar");
              }
            }

            async function handleExcluirFechamentoMeeiro(id: string) {
              setDeletingFechMeeiroId(id);
              try {
                const res = await fetch(`/api/fechamento-meeiro/${id}`, {
                  method: "DELETE",
                });
                if (!res.ok) throw new Error();
                setFechamentosMeeiroState((prev) =>
                  prev.filter((f) => f.id !== id),
                );
                setValesState((prev) =>
                  prev.map((v) =>
                    v.fechamentoMeeiroId === id
                      ? { ...v, status: "ABERTO", fechamentoMeeiroId: null }
                      : v,
                  ),
                );
                setPagamentosState((prev) =>
                  prev.map((p) =>
                    p.fechamentoMeeiroId === id
                      ? { ...p, status: "CONFIRMADO", fechamentoMeeiroId: null }
                      : p,
                  ),
                );
                setConfirmDeleteFechMeeiroId(null);
                router.refresh();
                toast.success("Fechamento excluído");
              } catch {
                toast.error("Erro ao excluir");
              } finally {
                setDeletingFechMeeiroId(null);
              }
            }

            return (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.5 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setFecharMeeiroModal(null)}
                  style={{
                    position: "fixed",
                    inset: 0,
                    background: "#000",
                    zIndex: 60,
                  }}
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, x: "-50%", y: "-50%" }}
                  animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
                  exit={{ opacity: 0, scale: 0.96, x: "-50%", y: "-50%" }}
                  style={{
                    position: "fixed",
                    top: "50%",
                    left: "50%",
                    background: "#fff",
                    borderRadius: 16,
                    width: 480,
                    maxWidth: "95vw",
                    maxHeight: "90vh",
                    overflowY: "auto",
                    zIndex: 70,
                    boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                  }}
                >
                  <div
                    style={{
                      padding: "20px 24px",
                      borderBottom: "1px solid #f3f4f6",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <h3
                        style={{
                          fontSize: 15,
                          fontWeight: 700,
                          color: NAVY,
                          margin: 0,
                        }}
                      >
                        Fechar Pagamento — {meeiro.nome}
                      </h3>
                      <p
                        style={{
                          fontSize: 12,
                          color: "#6b7280",
                          margin: "2px 0 0",
                        }}
                      >
                        {meeiro.produtorNome}
                      </p>
                    </div>
                    <button
                      onClick={() => setFecharMeeiroModal(null)}
                      style={{
                        background: "#f3f4f6",
                        border: "none",
                        borderRadius: 8,
                        padding: 6,
                        cursor: "pointer",
                        color: "#6b7280",
                      }}
                    >
                      <FontAwesomeIcon
                        icon={faXmark}
                        style={{ fontSize: 15 }}
                      />
                    </button>
                  </div>

                  <div
                    style={{
                      padding: "20px 24px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 14,
                    }}
                  >
                    <div
                      style={{
                        background: "#f8faff",
                        border: "1.5px solid #e0e7ff",
                        borderRadius: 10,
                        padding: "12px 14px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: "#6b7280",
                        }}
                      >
                        Saldo atual
                      </span>
                      <span
                        style={{ fontSize: 18, fontWeight: 800, color: NAVY }}
                      >
                        {fmtCurrency(brutoAcertado)}
                      </span>
                    </div>

                    <div className="grid-2" style={{ gap: 10 }}>
                      <FormField label="Início do período">
                        <input
                          type="date"
                          style={inputStyle}
                          value={fecharDataInicio}
                          onChange={(e) =>
                            setFecharDataInicio(e.target.value)
                          }
                        />
                      </FormField>
                      <FormField label="Fim do período">
                        <input
                          type="date"
                          style={inputStyle}
                          value={fecharDataFim}
                          onChange={(e) => setFecharDataFim(e.target.value)}
                        />
                      </FormField>
                    </div>

                    {/* O saldo do meeiro é somado por intervalo de datas, então
                        um período esticado demais recalcula colheita que já saiu
                        num fechamento anterior. */}
                    {diasJaPagosNoPeriodoMeeiro.length > 0 && (
                      <div
                        style={{
                          background: "#fff7ed",
                          border: "1.5px solid #fed7aa",
                          borderRadius: 10,
                          padding: "10px 14px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "#b45309",
                            textTransform: "uppercase",
                            marginBottom: 4,
                          }}
                        >
                          O período pega dias já pagos
                        </div>
                        <div style={{ fontSize: 12, color: "#92400e" }}>
                          {diasJaPagosNoPeriodoMeeiro.map((d) => fmtDate(d)).join(", ")} —
                          essas colheitas já entraram em fechamento anterior. Ajuste o
                          período para não pagar duas vezes.
                        </div>
                      </div>
                    )}

                    {/* Calendário dos dias de colheita incluídos */}
                    <div style={{ border: "1.5px solid #e0e7ff", borderRadius: 10, padding: 14, background: "#f8faff" }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: NAVY, marginBottom: 10, textTransform: "uppercase" as const, letterSpacing: 0.5 }}>
                        Dias de colheita neste fechamento
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                        <button
                          onClick={() => setFecharCalNav(n => { const d = new Date(n.year, n.month - 1); return { year: d.getFullYear(), month: d.getMonth() } })}
                          style={{ background: "none", border: "1px solid #e5e7eb", borderRadius: 6, cursor: "pointer", padding: "3px 10px", fontSize: 15, color: NAVY, lineHeight: 1 }}
                        >‹</button>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>
                          {new Date(fecharCalNav.year, fecharCalNav.month).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                        </span>
                        <button
                          onClick={() => setFecharCalNav(n => { const d = new Date(n.year, n.month + 1); return { year: d.getFullYear(), month: d.getMonth() } })}
                          style={{ background: "none", border: "1px solid #e5e7eb", borderRadius: 6, cursor: "pointer", padding: "3px 10px", fontSize: 15, color: NAVY, lineHeight: 1 }}
                        >›</button>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2, marginBottom: 8 }}>
                        {["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map((d, i) => (
                          <div key={i} style={{ textAlign: "center", fontSize: 10, color: "#9ca3af", fontWeight: 700, padding: "3px 0" }}>{d}</div>
                        ))}
                        {fecharCalDias.pads.map((_, i) => <div key={`em${i}`} />)}
                        {fecharCalDias.days.map(d => {
                          const ds = `${fecharCalDias.year}-${String(fecharCalDias.month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                          const sel = fecharDatasAdicionais.includes(ds);
                          const fechado = fechamentoDoDia(periodosFechadosMeeiro, ds);
                          const acertado = !!fechado;
                          const aberto = diasAbertosMeeiro.has(ds);
                          const bloqueado = acertado && !sel;
                          return (
                            <button key={ds} disabled={bloqueado}
                              title={fechado ? `Já pago no fechamento de ${fmtDate(fechado.ini)} a ${fmtDate(fechado.fim)}` : undefined}
                              onClick={() => {
                              setFecharDatasAdicionais(prev => prev.includes(ds) ? prev.filter(x => x !== ds) : [...prev, ds]);
                            }} style={{ padding: "5px 2px", border: "none", borderRadius: 6, cursor: bloqueado ? "not-allowed" : "pointer", fontSize: 12, fontWeight: sel || acertado || aberto ? 700 : 400, background: sel ? NAVY : acertado ? "#dcfce7" : aberto ? "#fff7ed" : "transparent", color: sel ? "#fff" : acertado ? "#15803d" : aberto ? "#b45309" : "#374151", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                              <span>{d}</span>
                              {(acertado || aberto) && (
                                <div style={{ display: "flex", gap: 2 }}>
                                  {acertado && <div style={{ width: 5, height: 5, borderRadius: "50%", background: sel ? "#86efac" : "#15803d" }} />}
                                  {aberto && <div style={{ width: 5, height: 5, borderRadius: "50%", background: sel ? "#fdba74" : "#b45309" }} />}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 10, color: "#6b7280", marginBottom: 8 }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "#15803d" }} /> já fechado (não selecionável)
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "#b45309" }} /> lançamento em aberto
                        </span>
                      </div>
                      {mesesAbertosMeeiro.length > 0 && (
                        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
                          <span style={{ fontSize: 10, color: "#6b7280", fontWeight: 600 }}>Meses em aberto:</span>
                          {mesesAbertosMeeiro.map((m) => {
                            const visivel = m.year === fecharCalNav.year && m.month === fecharCalNav.month;
                            return (
                              <button
                                key={m.ym}
                                onClick={() => setFecharCalNav({ year: m.year, month: m.month })}
                                style={{ background: visivel ? "#b45309" : "#fff7ed", color: visivel ? "#fff" : "#b45309", border: "1px solid #fed7aa", borderRadius: 20, padding: "2px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
                              >
                                {m.label} ({m.qtd})
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {fecharDatasAdicionais.length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {[...fecharDatasAdicionais].sort().map(ds => (
                            <span key={ds} style={{ background: `${NAVY}20`, color: NAVY, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
                              {new Date(ds + "T12:00:00").toLocaleDateString("pt-BR")}
                              <button onClick={() => {
                                const next = fecharDatasAdicionais.filter(x => x !== ds);
                                setFecharDatasAdicionais(next);
                                if (next.length > 0) { const sorted = [...next].sort(); setFecharDataInicio(sorted[0]); setFecharDataFim(sorted[sorted.length - 1]); }
                              }} style={{ background: "none", border: "none", cursor: "pointer", color: NAVY, padding: 0, fontSize: 14, lineHeight: 1 }}>×</button>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: "#9ca3af", textAlign: "center", padding: "4px 0" }}>Clique nos dias de colheita que entram neste fechamento</div>
                      )}
                    </div>

                    <FormField label="Data de pagamento">
                      <input
                        type="date"
                        style={inputStyle}
                        value={fecharDataPagamento}
                        onChange={(e) => setFecharDataPagamento(e.target.value)}
                      />
                    </FormField>

                    <div
                      style={{
                        background: "#f9fafb",
                        borderRadius: 10,
                        padding: "10px 14px",
                        border: "1px solid #e5e7eb",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span style={{ fontSize: 13, color: "#6b7280" }}>
                          Deduções (embalagem, vales, débitos) — valor
                          total do período; só a parte de {percentualMeeiro.toFixed(0)}%
                          do meeiro é descontada
                          <button
                            onClick={() => setFecharAjustar((v) => !v)}
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              fontSize: 11,
                              color: NAVY,
                              marginLeft: 6,
                              textDecoration: "underline",
                              padding: 0,
                            }}
                          >
                            {fecharAjustar ? "ocultar" : "ajustar"}
                          </button>
                        </span>
                        <span
                          style={{ fontWeight: 600, color: PINK }}
                        >
                          - {fmtCurrency(dedManual)}
                        </span>
                      </div>
                      {fecharAjustar && (
                        <div
                          className="grid-2"
                          style={{
                            background: "#fff",
                            borderRadius: 8,
                            padding: "10px 12px",
                            border: "1px solid #e0e7ff",
                            marginTop: 10,
                            gap: 8,
                          }}
                        >
                          {(
                            [
                              { label: "Embalagem", key: "bandejaEmbalagem" as const },
                              { label: "Vales Dinheiro", key: "valesDinheiro" as const },
                              { label: "Débitos Anteriores", key: "debitosAnteriores" as const },
                            ]
                          ).map(({ label, key }) => (
                            <div key={key}>
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "#6b7280",
                                  marginBottom: 3,
                                }}
                              >
                                {label}
                              </div>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                style={{
                                  ...inputStyle,
                                  fontSize: 13,
                                  padding: "7px 10px",
                                }}
                                value={fecharDedForm[key]}
                                onChange={(e) =>
                                  setFecharDedForm((f) => ({
                                    ...f,
                                    [key]: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {pagosAbsorviveis.length > 0 && (
                      <div
                        style={{
                          background: "#f9fafb",
                          borderRadius: 10,
                          padding: "10px 14px",
                          border: "1px solid #e5e7eb",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "#6b7280",
                            textTransform: "uppercase",
                            marginBottom: 6,
                          }}
                        >
                          Pagamentos avulsos já feitos — descontar deste
                          fechamento?
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          {pagosAbsorviveis.map((p) => (
                            <label
                              key={p.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                cursor: "pointer",
                                fontSize: 12,
                                color: "#374151",
                              }}
                            >
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={fecharPagosSelecionados.includes(
                                    p.id,
                                  )}
                                  onChange={(e) =>
                                    setFecharPagosSelecionados((prev) =>
                                      e.target.checked
                                        ? [...prev, p.id]
                                        : prev.filter((id) => id !== p.id),
                                    )
                                  }
                                />
                                {fmtDate(p.dataPag)}
                                {p.observacao ? ` — ${p.observacao}` : ""}
                              </span>
                              <span style={{ fontWeight: 700, color: PINK }}>
                                {fmtCurrency(p.valor)}
                              </span>
                            </label>
                          ))}
                        </div>
                        {pagosAnteriores > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              marginTop: 8,
                              paddingTop: 6,
                              borderTop: "1px solid #e5e7eb",
                              fontSize: 12,
                              color: "#6b7280",
                            }}
                          >
                            <span>Total a descontar</span>
                            <span style={{ fontWeight: 700, color: PINK }}>
                              - {fmtCurrency(pagosAnteriores)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {valesAbertosMeeiro.length > 0 && (
                      <div
                        style={{
                          background: "#fff7ed",
                          border: "1.5px solid #fed7aa",
                          borderRadius: 10,
                          padding: "10px 14px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "#b45309",
                            textTransform: "uppercase",
                            marginBottom: 6,
                          }}
                        >
                          Vales em aberto — descontar?
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          {valesAbertosMeeiro.map((v) => (
                            <label
                              key={v.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                cursor: "pointer",
                                fontSize: 12,
                                color: "#374151",
                              }}
                            >
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={fecharValesSelecionados.includes(
                                    v.id,
                                  )}
                                  onChange={(e) =>
                                    setFecharValesSelecionados((prev) =>
                                      e.target.checked
                                        ? [...prev, v.id]
                                        : prev.filter((id) => id !== v.id),
                                    )
                                  }
                                />
                                {fmtDate(v.data)}
                                {v.observacao ? ` — ${v.observacao}` : ""}
                              </span>
                              <span
                                style={{ fontWeight: 700, color: "#b45309" }}
                              >
                                {fmtCurrency(v.valor)}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    <PrecosFechamento
                      colheitas={colheitasFechar}
                      lados={["meeiro"]}
                      valor={fecharPrecos}
                      onChange={setFecharPrecos}
                    />

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "12px 14px",
                        background: "#f0fdf4",
                        border: "1.5px solid #bbf7d0",
                        borderRadius: 10,
                      }}
                    >
                      <span
                        style={{ fontSize: 14, fontWeight: 700, color: NAVY }}
                      >
                        Valor líquido a pagar
                      </span>
                      <span
                        style={{ fontSize: 20, fontWeight: 800, color: "#059669" }}
                      >
                        {fmtCurrency(valorPago)}
                      </span>
                    </div>

                    {fecharMeeiroError && (
                      <p
                        style={{
                          color: PINK,
                          fontSize: 13,
                          margin: 0,
                          padding: "8px 12px",
                          background: `${PINK}10`,
                          borderRadius: 8,
                        }}
                      >
                        {fecharMeeiroError}
                      </p>
                    )}

                    <button
                      onClick={handleCriarFechamentoMeeiro}
                      disabled={savingFecharMeeiro}
                      style={{
                        width: "100%",
                        padding: 13,
                        background: NAVY,
                        color: "#fff",
                        border: "none",
                        borderRadius: 10,
                        fontSize: 14,
                        fontWeight: 700,
                        cursor: savingFecharMeeiro ? "not-allowed" : "pointer",
                        opacity: savingFecharMeeiro ? 0.7 : 1,
                      }}
                    >
                      {savingFecharMeeiro
                        ? "Salvando..."
                        : "Criar Fechamento"}
                    </button>

                    {historico.length > 0 && (
                      <div
                        style={{
                          borderTop: "1px solid #f3f4f6",
                          paddingTop: 14,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "#9ca3af",
                            textTransform: "uppercase",
                            marginBottom: 8,
                          }}
                        >
                          Histórico de fechamentos
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          {historico.map((f) => (
                            <div
                              key={f.id}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                fontSize: 12,
                                padding: "8px 10px",
                                background: "#f9fafb",
                                borderRadius: 8,
                              }}
                            >
                              <span style={{ color: "#374151" }}>
                                {fmtDate(f.dataInicio)} a {fmtDate(f.dataFim)}
                                {f.combustivel +
                                  f.bandejaEmbalagem +
                                  f.valesDinheiro +
                                  f.creditos +
                                  f.debitosAnteriores >
                                0
                                  ? ` · deduções: -${fmtCurrency(
                                      f.combustivel +
                                        f.bandejaEmbalagem +
                                        f.valesDinheiro +
                                        f.creditos +
                                        f.debitosAnteriores,
                                    )}`
                                  : ""}
                                {f.valesDeduzidos > 0
                                  ? ` · vales: -${fmtCurrency(f.valesDeduzidos)}`
                                  : ""}
                              </span>
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <strong style={{ color: NAVY }}>
                                  {fmtCurrency(f.valorPago)}
                                </strong>
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    padding: "2px 8px",
                                    borderRadius: 12,
                                    background:
                                      f.status === "PAGO"
                                        ? "#f0fdf4"
                                        : "#fff7ed",
                                    color:
                                      f.status === "PAGO"
                                        ? "#16a34a"
                                        : "#b45309",
                                  }}
                                >
                                  {f.status === "PAGO"
                                    ? "Pago"
                                    : "Pendente"}
                                </span>
                                <button
                                  onClick={() =>
                                    window.open(
                                      `/imprimir/fechamento-meeiro/${f.id}`,
                                      "_blank",
                                    )
                                  }
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: "#6b7280",
                                    background: "none",
                                    border: "none",
                                    cursor: "pointer",
                                    textDecoration: "underline",
                                    padding: 0,
                                  }}
                                >
                                  imprimir
                                </button>
                                <button
                                  onClick={async () => {
                                    setEditFechMeeiroError('');
                                    setEditFechMeeiroForm({
                                      dataInicio: f.dataInicio.slice(0, 10),
                                      dataFim: f.dataFim.slice(0, 10),
                                      dataPagamento: f.dataPagamento.slice(0, 10),
                                      valorBruto: String(f.valorBruto),
                                      valorPago: String(f.valorPago),
                                      combustivel: String(f.combustivel),
                                      bandejaEmbalagem: String(f.bandejaEmbalagem),
                                      valesDinheiro: String(f.valesDinheiro),
                                      creditos: String(f.creditos),
                                      debitosAnteriores: String(f.debitosAnteriores),
                                      valesDeduzidos: String(f.valesDeduzidos),
                                    });
                                    setEditFechMeeiroColheitas([]);
    setEditFechMeeiroPrecos({});
                                    setEditFechMeeiroValesAbertos(0);
                                    setEditFechMeeiroTarget(f);
                                    try {
                                      const res = await fetch(`/api/fechamento-meeiro/${f.id}`);
                                      if (res.ok) {
                                        const data = await res.json();
                                        setEditFechMeeiroColheitas((data.colheitas ?? []).map(paraEditar));
                                        const valesAbertos = (data.vales ?? []).filter((v: { status: string }) => v.status === 'ABERTO').reduce((s: number, v: { valor: number }) => s + Number(v.valor), 0);
                                        setEditFechMeeiroValesAbertos(valesAbertos);
                                      }
                                    } catch { /* ignore */ }
                                  }}
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: NAVY,
                                    background: "none",
                                    border: "none",
                                    cursor: "pointer",
                                    textDecoration: "underline",
                                    padding: 0,
                                  }}
                                >
                                  editar
                                </button>
                                {f.status !== "PAGO" ? (
                                  <button
                                    onClick={() =>
                                      handleMarcarPagoMeeiro(f.id)
                                    }
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color: BLUE,
                                      background: "none",
                                      border: "none",
                                      cursor: "pointer",
                                      textDecoration: "underline",
                                      padding: 0,
                                    }}
                                  >
                                    marcar pago
                                  </button>
                                ) : (
                                  <button
                                    onClick={() =>
                                      handleDesmarcarPagoMeeiro(f.id)
                                    }
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color: "#6b7280",
                                      background: "none",
                                      border: "none",
                                      cursor: "pointer",
                                      textDecoration: "underline",
                                      padding: 0,
                                    }}
                                  >
                                    desmarcar pago
                                  </button>
                                )}
                                {f.status === "PAGO" ? null : confirmDeleteFechMeeiroId === f.id ? (
                                  <span
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 6,
                                      fontSize: 11,
                                    }}
                                  >
                                    <span style={{ color: "#6b7280" }}>
                                      Excluir?
                                    </span>
                                    <button
                                      onClick={() =>
                                        handleExcluirFechamentoMeeiro(f.id)
                                      }
                                      disabled={
                                        deletingFechMeeiroId === f.id
                                      }
                                      style={{
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: "#dc2626",
                                        background: "none",
                                        border: "none",
                                        cursor:
                                          deletingFechMeeiroId === f.id
                                            ? "wait"
                                            : "pointer",
                                        textDecoration: "underline",
                                        padding: 0,
                                      }}
                                    >
                                      {deletingFechMeeiroId === f.id
                                        ? "..."
                                        : "sim"}
                                    </button>
                                    <button
                                      onClick={() =>
                                        setConfirmDeleteFechMeeiroId(null)
                                      }
                                      style={{
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: "#6b7280",
                                        background: "none",
                                        border: "none",
                                        cursor: "pointer",
                                        textDecoration: "underline",
                                        padding: 0,
                                      }}
                                    >
                                      não
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    onClick={() =>
                                      setConfirmDeleteFechMeeiroId(f.id)
                                    }
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color: "#dc2626",
                                      background: "none",
                                      border: "none",
                                      cursor: "pointer",
                                      textDecoration: "underline",
                                      padding: 0,
                                    }}
                                  >
                                    excluir
                                  </button>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </>
            );
          })()}
      </AnimatePresence>

      {/* MODAL HISTÓRICO DE PAGAMENTOS */}
      <AnimatePresence>
        {showHistoricoPag && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowHistoricoPag(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 60,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 16,
                width: 640,
                maxWidth: "95vw",
                zIndex: 70,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                maxHeight: "85vh",
                overflowY: "auto",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  padding: "20px 24px",
                  borderBottom: "1px solid #f3f4f6",
                }}
              >
                <div>
                  <h2
                    style={{
                      fontSize: 17,
                      fontWeight: 700,
                      color: NAVY,
                      margin: 0,
                    }}
                  >
                    Histórico de pagamentos
                  </h2>
                  <p
                    style={{
                      fontSize: 13,
                      color: "#6b7280",
                      margin: "4px 0 0",
                    }}
                  >
                    Pagamentos confirmados aos meeiros.
                  </p>
                </div>
                <button
                  onClick={() => setShowHistoricoPag(false)}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#9ca3af",
                  }}
                >
                  <FontAwesomeIcon icon={faXmark} style={{ fontSize: 20 }} />
                </button>
              </div>
              <div style={{ padding: "12px 24px 24px" }}>
                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    flexWrap: "wrap",
                    alignItems: "flex-end",
                    marginBottom: 14,
                  }}
                >
                  <div style={{ flex: "1 1 180px", minWidth: 160 }}>
                    <label
                      style={{
                        display: "block",
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#6b7280",
                        marginBottom: 4,
                      }}
                    >
                      Buscar meeiro
                    </label>
                    <input
                      type="text"
                      value={histBuscaNome}
                      onChange={(e) => setHistBuscaNome(e.target.value)}
                      placeholder="Buscar por nome..."
                      style={{ ...inputStyle, fontSize: 13 }}
                    />
                  </div>
                  <div style={{ flex: "0 1 150px", minWidth: 130 }}>
                    <label
                      style={{
                        display: "block",
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#6b7280",
                        marginBottom: 4,
                      }}
                    >
                      De
                    </label>
                    <input
                      type="date"
                      value={histDataInicio}
                      onChange={(e) => setHistDataInicio(e.target.value)}
                      style={{ ...inputStyle, fontSize: 13 }}
                    />
                  </div>
                  <div style={{ flex: "0 1 150px", minWidth: 130 }}>
                    <label
                      style={{
                        display: "block",
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#6b7280",
                        marginBottom: 4,
                      }}
                    >
                      Até
                    </label>
                    <input
                      type="date"
                      value={histDataFim}
                      onChange={(e) => setHistDataFim(e.target.value)}
                      style={{ ...inputStyle, fontSize: 13 }}
                    />
                  </div>
                  {(histBuscaNome || histDataInicio || histDataFim) && (
                    <button
                      onClick={() => {
                        setHistBuscaNome("");
                        setHistDataInicio("");
                        setHistDataFim("");
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: BLUE,
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                        padding: "8px 4px",
                      }}
                    >
                      Limpar
                    </button>
                  )}
                </div>
                {(() => {
                  const nomeBusca = histBuscaNome.trim().toLowerCase();
                  const historico = [...pagamentosState]
                    .filter((p) => p.status === "CONFIRMADO" || p.status === "DESCONTADO")
                    .filter((p) => {
                      if (nomeBusca) {
                        const meeiro = parceirosState.find(
                          (m) => m.id === p.parceiroId,
                        );
                        if (
                          !(meeiro?.nome ?? "")
                            .toLowerCase()
                            .includes(nomeBusca)
                        )
                          return false;
                      }
                      const dia = p.dataPag.slice(0, 10);
                      if (histDataInicio && dia < histDataInicio) return false;
                      if (histDataFim && dia > histDataFim) return false;
                      return true;
                    })
                    .sort(
                      (a, b) =>
                        new Date(b.dataPag).getTime() -
                        new Date(a.dataPag).getTime(),
                    );
                  const temFiltro = Boolean(
                    nomeBusca || histDataInicio || histDataFim,
                  );
                  if (historico.length === 0)
                    return (
                      <p
                        style={{
                          textAlign: "center",
                          color: "#9ca3af",
                          padding: "32px 0",
                        }}
                      >
                        {temFiltro
                          ? "Nenhum pagamento encontrado para os filtros"
                          : "Nenhum pagamento registrado"}
                      </p>
                    );
                  return (
                    <table
                      style={{ width: "100%", borderCollapse: "collapse" }}
                    >
                      <thead>
                        <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                          {[
                            "Meeiro",
                            "Valor",
                            "Forma",
                            "Data",
                            "Conta",
                            "Observação",
                          ].map((h) => (
                            <th
                              key={h}
                              style={{
                                padding: "10px 12px",
                                textAlign: "left",
                                fontSize: 12,
                                fontWeight: 600,
                                color: "#6b7280",
                              }}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {historico.map((p) => {
                          const meeiro = parceirosState.find(
                            (m) => m.id === p.parceiroId,
                          );
                          return (
                            <tr
                              key={p.id}
                              style={{ borderBottom: "1px solid #f9fafb" }}
                            >
                              <td
                                style={{
                                  padding: "10px 12px",
                                  fontSize: 13,
                                  color: BLUE,
                                  fontWeight: 600,
                                  textTransform: "uppercase",
                                }}
                              >
                                {meeiro?.nome ?? "—"}
                              </td>
                              <td
                                style={{
                                  padding: "10px 12px",
                                  fontSize: 13,
                                  color: GREEN,
                                  fontWeight: 600,
                                }}
                              >
                                {fmtCurrency(p.valor)}
                              </td>
                              <td
                                style={{
                                  padding: "10px 12px",
                                  fontSize: 13,
                                  color: "#374151",
                                }}
                              >
                                {p.formaPag}
                              </td>
                              <td
                                style={{
                                  padding: "10px 12px",
                                  fontSize: 13,
                                  color: "#374151",
                                }}
                              >
                                {fmtDate(p.dataPag)}
                              </td>
                              <td
                                style={{
                                  padding: "10px 12px",
                                  fontSize: 13,
                                  color: "#374151",
                                }}
                              >
                                {p.conta ?? "—"}
                              </td>
                              <td
                                style={{
                                  padding: "10px 12px",
                                  fontSize: 13,
                                  color: "#374151",
                                }}
                              >
                                {p.observacao ?? "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* MODAL ROCA */}
      <AnimatePresence>
        {showModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowModal(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 60,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 16,
                width: 700,
                maxWidth: "95vw",
                zIndex: 70,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                maxHeight: "92vh",
                overflowY: "auto",
              }}
            >
              <div style={{ padding: "24px 28px" }}>
                <div
                  style={{
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 12,
                    padding: 22,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                      marginBottom: 20,
                    }}
                  >
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: "50%",
                        background: GREEN + "15",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <FontAwesomeIcon
                        icon={faLeaf}
                        style={{ fontSize: 18, color: GREEN }}
                      />
                    </div>
                    <div>
                      <h3
                        style={{
                          fontSize: 16,
                          fontWeight: 700,
                          color: NAVY,
                          margin: 0,
                        }}
                      >
                        Informações da roça
                      </h3>
                      <p
                        style={{
                          fontSize: 12,
                          color: "#6b7280",
                          margin: "2px 0 0",
                        }}
                      >
                        Identificação, datas de plantio/colheita e mudas; a
                        produtividade por pé vem dos lançamentos.
                      </p>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 16,
                    }}
                  >
                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <FontAwesomeIcon
                          icon={faUsers}
                          style={{ fontSize: 14, color: BLUE }}
                        />{" "}
                        Produtor <span style={{ color: PINK }}>*</span>
                      </label>
                      <select
                        value={form.produtorId}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, produtorId: e.target.value }))
                        }
                        style={inputStyle}
                      >
                        <option value="">
                          Selecione o produtor responsável
                        </option>
                        {produtoresState.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.codigo ? `${p.codigo} – ` : ""}
                            {p.nome}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid-2" style={{ gap: 14 }}>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ color: "#6b7280", fontWeight: 700 }}>
                            #
                          </span>{" "}
                          Código da roça
                        </label>
                        <input
                          value={form.codigo}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, codigo: e.target.value }))
                          }
                          placeholder="Ex: R001 – ou em branco para o sistema gerar"
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faFileLines}
                            style={{ fontSize: 14, color: BLUE }}
                          />{" "}
                          Nome ou identificação{" "}
                          <span style={{ color: PINK }}>*</span>
                        </label>
                        <input
                          value={form.nome}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, nome: e.target.value }))
                          }
                          placeholder="Ex: Roça do Fundão"
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke={BLUE}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        Localização{" "}
                        <span
                          style={{
                            fontSize: 11,
                            color: "#9ca3af",
                            fontWeight: 400,
                          }}
                        >
                          (opcional)
                        </span>
                      </label>
                      <textarea
                        value={form.localizacao}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            localizacao: e.target.value,
                          }))
                        }
                        rows={3}
                        placeholder="Onde fica a roça (ponto de referência, comunidade, cidade, etc.)"
                        style={{
                          ...inputStyle,
                          resize: "vertical",
                          minHeight: 76,
                        }}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <FontAwesomeIcon
                          icon={faLeaf}
                          style={{ fontSize: 14, color: GREEN }}
                        />{" "}
                        Quantidade de mudas plantadas{" "}
                        <span
                          style={{
                            fontSize: 11,
                            color: "#9ca3af",
                            fontWeight: 400,
                          }}
                        >
                          (opcional)
                        </span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={form.mudasPlantadas}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            mudasPlantadas: e.target.value,
                          }))
                        }
                        placeholder="Ex: 5000"
                        style={inputStyle}
                      />
                    </div>

                    <div className="grid-2" style={{ gap: 14 }}>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faCalendarDays}
                            style={{ fontSize: 14, color: BLUE }}
                          />{" "}
                          Data do plantio{" "}
                          <span
                            style={{
                              fontSize: 11,
                              color: "#9ca3af",
                              fontWeight: 400,
                            }}
                          >
                            (opcional)
                          </span>
                        </label>
                        <input
                          type="date"
                          value={form.dataPlantio}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              dataPlantio: e.target.value,
                            }))
                          }
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faCalendarDays}
                            style={{ fontSize: 14, color: BLUE }}
                          />{" "}
                          Início da colheita{" "}
                          <span
                            style={{
                              fontSize: 11,
                              color: "#9ca3af",
                              fontWeight: 400,
                            }}
                          >
                            (opcional)
                          </span>
                        </label>
                        <input
                          type="date"
                          value={form.dataColheita}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              dataColheita: e.target.value,
                            }))
                          }
                          style={inputStyle}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                {formError && (
                  <div
                    style={{
                      marginTop: 12,
                      color: PINK,
                      fontSize: 13,
                      background: "#fee2e2",
                      borderRadius: 8,
                      padding: "8px 12px",
                    }}
                  >
                    {formError}
                  </div>
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  justifyContent: "flex-end",
                  padding: "0 28px 24px",
                }}
              >
                <button
                  onClick={() => setShowModal(false)}
                  style={{
                    background: "#fff",
                    color: "#374151",
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "10px 22px",
                    fontSize: 14,
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  style={{
                    background: BLUE,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 28px",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {saving ? "Salvando..." : editing ? "Salvar" : "Salvar roça"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* MODAL PRODUTOR */}
      <AnimatePresence>
        {showProdutorModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProdutorModal(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 60,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 16,
                width: 560,
                maxWidth: "95vw",
                zIndex: 70,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                maxHeight: "92vh",
                overflowY: "auto",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  padding: "24px 28px 20px",
                  borderBottom: "1px solid #f3f4f6",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "50%",
                      background: BLUE + "15",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <FontAwesomeIcon
                      icon={faUsers}
                      style={{ fontSize: 20, color: BLUE }}
                    />
                  </div>
                  <div>
                    <h2
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color: NAVY,
                        margin: 0,
                      }}
                    >
                      {editingProdutor ? "Editar Produtor" : "Novo Produtor"}
                    </h2>
                    <p
                      style={{
                        fontSize: 13,
                        color: "#6b7280",
                        margin: "2px 0 0",
                      }}
                    >
                      Cadastre o responsável pela roça.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowProdutorModal(false)}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#9ca3af",
                  }}
                >
                  <FontAwesomeIcon icon={faXmark} style={{ fontSize: 20 }} />
                </button>
              </div>
              <div
                style={{
                  padding: "20px 28px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 18,
                }}
              >
                <FormField label="Código (opcional)">
                  <input
                    value={produtorForm.codigo}
                    onChange={(e) =>
                      setProdutorForm((f) => ({ ...f, codigo: e.target.value }))
                    }
                    placeholder="P001 - ou em branco para o sistema gerar"
                    style={inputStyle}
                  />
                </FormField>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 13,
                      fontWeight: 600,
                      color: NAVY,
                      marginBottom: 10,
                    }}
                  >
                    Tipo de Produtor
                  </label>
                  <div className="grid-2">
                    {[
                      {
                        value: "JURIDICA",
                        label: "Pessoa Jurídica",
                        sub: "CNPJ",
                      },
                      { value: "FISICA", label: "Pessoa Física", sub: "CPF" },
                    ].map((opt) => {
                      const sel = produtorForm.tipo === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setProdutorForm((f) => ({ ...f, tipo: opt.value }))
                          }
                          style={{
                            position: "relative",
                            padding: "20px 12px 16px",
                            border: `2px solid ${sel ? BLUE : "#e5e7eb"}`,
                            borderRadius: 12,
                            background: sel ? BLUE + "08" : "#fff",
                            cursor: "pointer",
                            textAlign: "center",
                          }}
                        >
                          {sel && (
                            <div
                              style={{
                                position: "absolute",
                                top: 8,
                                right: 8,
                                width: 20,
                                height: 20,
                                borderRadius: "50%",
                                background: BLUE,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              <FontAwesomeIcon
                                icon={faCircleCheck}
                                style={{ fontSize: 13, color: "#fff" }}
                              />
                            </div>
                          )}
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: 700,
                              color: sel ? BLUE : NAVY,
                            }}
                          >
                            {opt.label}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "#9ca3af",
                              marginTop: 3,
                            }}
                          >
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <FormField label="Nome *">
                  <input
                    value={produtorForm.nome}
                    onChange={(e) =>
                      setProdutorForm((f) => ({ ...f, nome: e.target.value }))
                    }
                    placeholder="Nome completo do produtor"
                    style={inputStyle}
                  />
                </FormField>
                {produtorForm.tipo === "FISICA" ? (
                  <FormField label="CPF">
                    <input
                      value={produtorForm.cpf}
                      onChange={(e) =>
                        setProdutorForm((f) => ({ ...f, cpf: e.target.value }))
                      }
                      placeholder="000.000.000-00"
                      style={inputStyle}
                    />
                  </FormField>
                ) : (
                  <>
                    <FormField label="CNPJ">
                      <input
                        value={produtorForm.cnpj}
                        onChange={(e) =>
                          setProdutorForm((f) => ({
                            ...f,
                            cnpj: e.target.value,
                          }))
                        }
                        placeholder="00.000.000/0000-00"
                        style={inputStyle}
                      />
                    </FormField>
                    <FormField label="Inscrição Estadual">
                      <input
                        value={produtorForm.inscricaoEstadual}
                        onChange={(e) =>
                          setProdutorForm((f) => ({
                            ...f,
                            inscricaoEstadual: e.target.value,
                          }))
                        }
                        style={inputStyle}
                      />
                    </FormField>
                  </>
                )}
                <div className="grid-2">
                  <FormField label="Telefone">
                    <input
                      value={produtorForm.telefone}
                      onChange={(e) =>
                        setProdutorForm((f) => ({
                          ...f,
                          telefone: e.target.value,
                        }))
                      }
                      placeholder="(00) 00000-0000"
                      style={inputStyle}
                    />
                  </FormField>
                  <FormField label="Endereço">
                    <input
                      value={produtorForm.endereco}
                      onChange={(e) =>
                        setProdutorForm((f) => ({
                          ...f,
                          endereco: e.target.value,
                        }))
                      }
                      style={inputStyle}
                    />
                  </FormField>
                </div>
                {produtorFormError && (
                  <div
                    style={{
                      color: PINK,
                      fontSize: 13,
                      background: "#fee2e2",
                      borderRadius: 8,
                      padding: "8px 12px",
                    }}
                  >
                    {produtorFormError}
                  </div>
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  padding: "16px 28px 24px",
                  borderTop: "1px solid #f3f4f6",
                }}
              >
                <button
                  onClick={() => setShowProdutorModal(false)}
                  style={{
                    flex: 1,
                    background: "#f3f4f6",
                    color: "#374151",
                    border: "none",
                    borderRadius: 8,
                    padding: "11px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveProdutor}
                  disabled={savingProdutor}
                  style={{
                    flex: 2,
                    background: BLUE,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "11px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {savingProdutor ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* MODAL MEEIRO */}
      <AnimatePresence>
        {showMeeiroModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowMeeiroModal(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 60,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 16,
                width: 720,
                maxWidth: "95vw",
                zIndex: 70,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                maxHeight: "92vh",
                overflowY: "auto",
              }}
            >
              <div style={{ padding: "24px 28px" }}>
                <div
                  style={{
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 12,
                    padding: 22,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                      marginBottom: 20,
                    }}
                  >
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: "50%",
                        background: BLUE + "15",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <FontAwesomeIcon
                        icon={faUsers}
                        style={{ fontSize: 18, color: BLUE }}
                      />
                    </div>
                    <div>
                      <h3
                        style={{
                          fontSize: 16,
                          fontWeight: 700,
                          color: NAVY,
                          margin: 0,
                        }}
                      >
                        Informações do meeiro
                      </h3>
                      <p
                        style={{
                          fontSize: 12,
                          color: "#6b7280",
                          margin: "2px 0 0",
                        }}
                      >
                        Defina o produtor responsável, código, nome e dados
                        básicos do meeiro.
                      </p>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 16,
                    }}
                  >
                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <FontAwesomeIcon
                          icon={faUsers}
                          style={{ fontSize: 14, color: BLUE }}
                        />{" "}
                        Produtor <span style={{ color: PINK }}>*</span>
                      </label>
                      <select
                        value={meeiroForm.produtorId}
                        onChange={(e) =>
                          setMeeiroForm((f) => ({
                            ...f,
                            produtorId: e.target.value,
                          }))
                        }
                        style={inputStyle}
                      >
                        <option value="">
                          Selecione o produtor responsável
                        </option>
                        {produtoresState.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.codigo ? `${p.codigo} – ` : ""}
                            {p.nome}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid-2" style={{ gap: 14 }}>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ color: "#6b7280", fontWeight: 700 }}>
                            #
                          </span>{" "}
                          Código do meeiro
                        </label>
                        <input
                          value={meeiroForm.codigo}
                          onChange={(e) =>
                            setMeeiroForm((f) => ({
                              ...f,
                              codigo: e.target.value,
                            }))
                          }
                          placeholder="Ex: M001 – ou em branco para o sistema gerar"
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faFileLines}
                            style={{ fontSize: 14, color: BLUE }}
                          />{" "}
                          Nome <span style={{ color: PINK }}>*</span>
                        </label>
                        <input
                          value={meeiroForm.nome}
                          onChange={(e) =>
                            setMeeiroForm((f) => ({
                              ...f,
                              nome: e.target.value,
                            }))
                          }
                          placeholder="Nome completo"
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <FontAwesomeIcon
                          icon={faFileLines}
                          style={{ fontSize: 14, color: BLUE }}
                        />{" "}
                        Nome fantasia{" "}
                        <span
                          style={{
                            fontSize: 11,
                            color: "#9ca3af",
                            fontWeight: 400,
                          }}
                        >
                          (opcional)
                        </span>
                      </label>
                      <input
                        value={meeiroForm.nomeFantasia}
                        onChange={(e) =>
                          setMeeiroForm((f) => ({
                            ...f,
                            nomeFantasia: e.target.value,
                          }))
                        }
                        placeholder="Nome fantasia"
                        style={inputStyle}
                      />
                    </div>

                    <div className="grid-2" style={{ gap: 14 }}>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ color: "#6b7280", fontWeight: 700 }}>
                            #
                          </span>{" "}
                          CPF{" "}
                          <span
                            style={{
                              fontSize: 11,
                              color: "#9ca3af",
                              fontWeight: 400,
                            }}
                          >
                            (opcional)
                          </span>
                        </label>
                        <input
                          value={meeiroForm.cpf}
                          onChange={(e) =>
                            setMeeiroForm((f) => ({
                              ...f,
                              cpf: e.target.value,
                            }))
                          }
                          placeholder="000.000.000-00"
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            color: NAVY,
                            marginBottom: 6,
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faDollarSign}
                            style={{ fontSize: 14, color: BLUE }}
                          />{" "}
                          Porcentagem padrão (%)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={meeiroForm.percentual}
                          onChange={(e) =>
                            setMeeiroForm((f) => ({
                              ...f,
                              percentual: e.target.value,
                            }))
                          }
                          placeholder="40"
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <FontAwesomeIcon
                          icon={faDollarSign}
                          style={{ fontSize: 14, color: ORANGE }}
                        />{" "}
                        Valor embalagem por caixa (R$)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={meeiroForm.valorEmba}
                        onChange={(e) =>
                          setMeeiroForm((f) => ({
                            ...f,
                            valorEmba: e.target.value,
                          }))
                        }
                        placeholder="1.40"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke={BLUE}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 2.22h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                        </svg>
                        Telefone{" "}
                        <span
                          style={{
                            fontSize: 11,
                            color: "#9ca3af",
                            fontWeight: 400,
                          }}
                        >
                          (opcional)
                        </span>
                      </label>
                      <input
                        value={meeiroForm.telefone}
                        onChange={(e) =>
                          setMeeiroForm((f) => ({
                            ...f,
                            telefone: e.target.value,
                          }))
                        }
                        placeholder="(00) 00000-0000"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke={BLUE}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="2" y="5" width="20" height="14" rx="2" />
                          <line x1="2" y1="10" x2="22" y2="10" />
                        </svg>
                        Chave PIX{" "}
                        <span
                          style={{
                            fontSize: 11,
                            color: "#9ca3af",
                            fontWeight: 400,
                          }}
                        >
                          (opcional, até 140 caracteres)
                        </span>
                      </label>
                      <input
                        value={meeiroForm.chavePix}
                        maxLength={140}
                        onChange={(e) =>
                          setMeeiroForm((f) => ({
                            ...f,
                            chavePix: e.target.value,
                          }))
                        }
                        placeholder="CPF, celular, e-mail ou chave aleatória"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke={BLUE}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        Endereço{" "}
                        <span
                          style={{
                            fontSize: 11,
                            color: "#9ca3af",
                            fontWeight: 400,
                          }}
                        >
                          (opcional)
                        </span>
                      </label>
                      <textarea
                        value={meeiroForm.endereco}
                        onChange={(e) =>
                          setMeeiroForm((f) => ({
                            ...f,
                            endereco: e.target.value,
                          }))
                        }
                        rows={3}
                        placeholder="Endereço completo"
                        style={{
                          ...inputStyle,
                          resize: "vertical",
                          minHeight: 76,
                        }}
                      />
                    </div>
                  </div>
                </div>
                {meeiroFormError && (
                  <div
                    style={{
                      marginTop: 12,
                      color: PINK,
                      fontSize: 13,
                      background: "#fee2e2",
                      borderRadius: 8,
                      padding: "8px 12px",
                    }}
                  >
                    {meeiroFormError}
                  </div>
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  justifyContent: "flex-end",
                  padding: "0 28px 24px",
                }}
              >
                <button
                  onClick={() => setShowMeeiroModal(false)}
                  style={{
                    background: "#fff",
                    color: "#374151",
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "10px 22px",
                    fontSize: 14,
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveMeeiro}
                  disabled={savingMeeiro}
                  style={{
                    background: BLUE,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 28px",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {savingMeeiro
                    ? "Salvando..."
                    : editingMeeiro
                      ? "Salvar"
                      : "Cadastrar"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* MODAL PRODUTO */}
      <AnimatePresence>
        {showProdutoModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProdutoModal(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 60,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 16,
                width: 520,
                maxWidth: "95vw",
                zIndex: 70,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                maxHeight: "92vh",
                overflowY: "auto",
              }}
            >
              <div style={{ padding: "24px 28px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    marginBottom: 6,
                  }}
                >
                  <h2
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      color: NAVY,
                      margin: 0,
                    }}
                  >
                    {editingProduto ? "Editar Produto" : "Novo Produto"}
                  </h2>
                  <button
                    onClick={() => setShowProdutoModal(false)}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "#9ca3af",
                    }}
                  >
                    <FontAwesomeIcon icon={faXmark} style={{ fontSize: 18 }} />
                  </button>
                </div>
                <p
                  style={{
                    fontSize: 13,
                    color: "#6b7280",
                    margin: "0 0 20px",
                    lineHeight: 1.5,
                  }}
                >
                  Cadastre um produto no catálogo geral (disponível para
                  qualquer produtor) ou vincule a um produtor específico.
                  Produtos do catálogo podem ser usados em qualquer lançamento.
                </p>

                <div
                  style={{ display: "flex", flexDirection: "column", gap: 16 }}
                >
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: 13,
                        fontWeight: 600,
                        color: NAVY,
                        marginBottom: 6,
                      }}
                    >
                      Onde cadastrar
                    </label>
                    <select
                      value={produtoForm.ondeCadastrar}
                      onChange={(e) =>
                        setProdutoForm((f) => ({
                          ...f,
                          ondeCadastrar: e.target.value,
                          produtorId:
                            e.target.value === "catalogo" ? "" : f.produtorId,
                        }))
                      }
                      style={{ ...inputStyle, border: `2px solid ${BLUE}` }}
                    >
                      <option value="catalogo">
                        Catálogo geral (qualquer produtor)
                      </option>
                      <option value="produtor">
                        Vincular a um produtor específico
                      </option>
                    </select>
                    <p style={{ fontSize: 12, color: BLUE, margin: "6px 0 0" }}>
                      {produtoForm.ondeCadastrar === "catalogo"
                        ? "O produto ficará disponível para todos os produtores nos lançamentos."
                        : "O produto ficará disponível apenas para o produtor selecionado."}
                    </p>
                  </div>

                  {produtoForm.ondeCadastrar === "produtor" && (
                    <div>
                      <label
                        style={{
                          display: "block",
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        Produtor
                      </label>
                      <select
                        value={produtoForm.produtorId}
                        onChange={(e) =>
                          setProdutoForm((f) => ({
                            ...f,
                            produtorId: e.target.value,
                          }))
                        }
                        style={inputStyle}
                      >
                        <option value="">Selecione o produtor</option>
                        {produtoresState.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.codigo ? `${p.codigo} – ` : ""}
                            {p.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid-2" style={{ gap: 14 }}>
                    <div>
                      <label
                        style={{
                          display: "block",
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        Código do produto
                      </label>
                      <input
                        value={produtoForm.sku}
                        onChange={(e) =>
                          setProdutoForm((f) => ({ ...f, sku: e.target.value }))
                        }
                        placeholder="Deixe em branco para gerar automaticamente"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label
                        style={{
                          display: "block",
                          fontSize: 13,
                          fontWeight: 600,
                          color: NAVY,
                          marginBottom: 6,
                        }}
                      >
                        Nome do produto
                      </label>
                      <input
                        value={produtoForm.nome}
                        onChange={(e) =>
                          setProdutoForm((f) => ({
                            ...f,
                            nome: e.target.value,
                          }))
                        }
                        placeholder="Ex: Milho"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: 13,
                        fontWeight: 600,
                        color: NAVY,
                        marginBottom: 6,
                      }}
                    >
                      Unidade de medida
                    </label>
                    <select
                      value={produtoForm.unidade}
                      onChange={(e) =>
                        setProdutoForm((f) => ({
                          ...f,
                          unidade: e.target.value,
                        }))
                      }
                      style={inputStyle}
                    >
                      {UNIDADES.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {produtoFormError && (
                  <div
                    style={{
                      marginTop: 12,
                      color: PINK,
                      fontSize: 13,
                      background: "#fee2e2",
                      borderRadius: 8,
                      padding: "8px 12px",
                    }}
                  >
                    {produtoFormError}
                  </div>
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  justifyContent: "flex-end",
                  padding: "0 28px 24px",
                }}
              >
                <button
                  onClick={() => setShowProdutoModal(false)}
                  style={{
                    background: "#fff",
                    color: "#374151",
                    border: "1.5px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "10px 22px",
                    fontSize: 14,
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveProduto}
                  disabled={savingProduto}
                  style={{
                    background: BLUE,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 28px",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {savingProduto
                    ? "Salvando..."
                    : editingProduto
                      ? "Salvar"
                      : "Cadastrar"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* MODAL LANCAMENTO */}
      <AnimatePresence>
        {showLancModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLancModal(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 60,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.95, x: "-50%", y: "-50%" }}
              className="lanc-modal"
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 16,
                width: 780,
                maxWidth: "96vw",
                zIndex: 70,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                maxHeight: "96vh",
                overflowY: "auto",
              }}
            >
              {/* Tudo cabe numa tela só, sem rolar: campos lado a lado e
                  numerados na ordem de preenchimento (1 → 4). */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: "14px 22px",
                  borderBottom: "1px solid #f3f4f6",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700, color: NAVY, margin: 0 }}>
                    Novo Lançamento de Produção
                  </h2>
                  <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>
                    Preencha seguindo os números, de 1 a 5.
                  </p>
                </div>
                <button
                  onClick={() => setShowLancModal(false)}
                  aria-label="Fechar"
                  style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", flexShrink: 0 }}
                >
                  <FontAwesomeIcon icon={faXmark} style={{ fontSize: 20 }} />
                </button>
              </div>

              <div style={{ padding: "14px 22px", display: "flex", flexDirection: "column", gap: 12 }}>
                {/* 1 Produtor · 2 Data · 3 Roça — na mesma linha */}
                <div className="lanc-m-linha1" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                  <div className="lanc-m-cheia" style={{ flex: "2 1 260px", minWidth: 0 }}>
                    <label style={lancLbl}><span style={lancNum}>1</span>Produtor</label>
                    <SelectBusca
                      value={lancForm.produtorId}
                      onChange={(v) =>
                        setLancForm((f) => ({
                          ...f,
                          produtorId: v,
                          rocaId: "",
                          meeiroIds: [],
                        }))
                      }
                      options={produtoresState.map((p) => ({
                        value: p.id,
                        label: `${p.codigo ? `${p.codigo} – ` : ""}${p.nome}`,
                      }))}
                      placeholder="Selecione o produtor"
                      style={inputStyle}
                    />
                  </div>
                  <div style={{ flex: "1 1 140px", minWidth: 0 }}>
                    <label style={lancLbl}><span style={lancNum}>2</span>Data</label>
                    <input
                      type="date"
                      value={lancForm.data}
                      onChange={(e) => setLancForm((f) => ({ ...f, data: e.target.value }))}
                      style={inputStyle}
                    />
                  </div>
                  <div style={{ flex: "1.4 1 170px", minWidth: 0 }}>
                    <label style={lancLbl}><span style={lancNum}>3</span>Roça</label>
                    <select
                      value={lancForm.rocaId}
                      onChange={(e) => setLancForm((f) => ({ ...f, rocaId: e.target.value }))}
                      style={inputStyle}
                      disabled={!lancForm.produtorId}
                    >
                      <option value="">{lancForm.produtorId ? "Selecione a roça" : "Falta o produtor"}</option>
                      {rocasDoProdutor.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.codigo ? `${r.codigo} – ` : ""}
                          {r.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 4 Meeiros (seletor + escolhidos) e, ao lado, o combustível */}
                <div className="lanc-m-linha2" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start" }}>
                <div className="lanc-m-cheia" style={{ flex: "3 1 300px", minWidth: 0 }}>
                  <label style={lancLbl}><span style={lancNum}>4</span>Meeiros participantes</label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) toggleMeeiro(e.target.value);
                      }}
                      style={{ ...inputStyle, flex: "1 1 220px", minWidth: 0 }}
                      disabled={!lancForm.produtorId}
                    >
                      <option value="">
                        {!lancForm.produtorId
                          ? "Escolha o produtor primeiro"
                          : meeirosDoProdutor.length === 0
                            ? "Este produtor não tem meeiro"
                            : "Selecione o meeiro"}
                      </option>
                      {meeirosDoProdutor
                        .filter((m) => !lancForm.meeiroIds.includes(m.id))
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nome} ({m.percentual}%)
                          </option>
                        ))}
                    </select>
                    {lancForm.meeiroIds.map((id) => {
                      const m = parceirosState.find((p) => p.id === id);
                      if (!m) return null;
                      return (
                        <span
                          key={id}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            background: BLUE + "15",
                            color: BLUE,
                            padding: "6px 12px",
                            borderRadius: 20,
                            fontSize: 13,
                            fontWeight: 600,
                          }}
                        >
                          {m.nome} ({m.percentual}%)
                          <button
                            onClick={() => toggleMeeiro(id)}
                            aria-label={`Tirar ${m.nome}`}
                            style={{ background: "none", border: "none", cursor: "pointer", color: BLUE, padding: 0, display: "flex" }}
                          >
                            <FontAwesomeIcon icon={faXmark} style={{ fontSize: 12 }} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
                <div style={{ flex: "1 1 150px", minWidth: 0 }}>
                  <label style={{ ...lancLbl, fontWeight: 600 }}>Combustível (R$) <span style={{ fontWeight: 400, color: "#9ca3af", fontSize: 12 }}>opcional</span></label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={lancForm.combustivel}
                    onChange={(e) => setLancForm((f) => ({ ...f, combustivel: e.target.value }))}
                    placeholder="0,00"
                    style={inputStyle}
                  />
                </div>
                </div>

                {/* 5 Produtos — todos os campos numa linha + itens adicionados */}
                <div style={{ border: "1.5px solid #e5e7eb", borderRadius: 12, padding: "12px 14px" }}>
                  <label style={{ ...lancLbl, marginBottom: 8 }}><span style={lancNum}>5</span>Produtos</label>
                  <div className="lanc-m-prod" style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                    <div className="lanc-m-cheia" style={{ flex: "3 1 160px", minWidth: 0 }}>
                      <label style={lancSub}>Produto</label>
                      <select
                        value={lancForm.produtoId}
                        onChange={(e) => {
                          const prod = produtosState.find((p) => p.id === e.target.value);
                          setLancForm((f) => ({
                            ...f,
                            produtoId: e.target.value,
                            preco: prod ? String(prod.preco) : f.preco,
                          }));
                        }}
                        style={inputStyle}
                      >
                        <option value="">Selecione o produto</option>
                        {produtosState.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ flex: "1 1 64px", minWidth: 0 }}>
                      <label style={lancSub}>Qtde</label>
                      <input
                        type="number"
                        min="0"
                        value={lancForm.quantidade}
                        onChange={(e) => setLancForm((f) => ({ ...f, quantidade: e.target.value }))}
                        placeholder="0"
                        style={inputStyle}
                      />
                    </div>
                    <div style={{ flex: "1 1 76px", minWidth: 0 }}>
                      <label style={lancSub}>Preço un.</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={lancForm.preco}
                        onChange={(e) => setLancForm((f) => ({ ...f, preco: e.target.value }))}
                        placeholder="0,00"
                        style={inputStyle}
                      />
                    </div>
                    <div style={{ flex: "1 1 80px", minWidth: 0 }}>
                      <label style={lancSub}>Embalagem</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={lancForm.bandejaEmbalagem}
                        onChange={(e) => setLancForm((f) => ({ ...f, bandejaEmbalagem: e.target.value }))}
                        placeholder="0,00"
                        style={inputStyle}
                      />
                    </div>
                    <div style={{ flex: "1 1 70px", minWidth: 0 }}>
                      <label style={lancSub}>Nº Doc.</label>
                      <input
                        type="text"
                        value={lancForm.nrDoc}
                        onChange={(e) => setLancForm((f) => ({ ...f, nrDoc: e.target.value }))}
                        placeholder="0000"
                        aria-invalid={!!notaJaLancadaNaTela(lancForm.nrDoc)}
                        style={
                          notaJaLancadaNaTela(lancForm.nrDoc)
                            ? { ...inputStyle, borderColor: "#dc2626", background: "#fef2f2" }
                            : inputStyle
                        }
                      />
                    </div>
                    <button
                      className="lanc-m-cheia"
                      onClick={addLancItem}
                      disabled={!lancForm.produtoId || !lancForm.quantidade}
                      style={{
                        background: !lancForm.produtoId || !lancForm.quantidade ? "#9ca3af" : BLUE,
                        color: "#fff",
                        border: "none",
                        borderRadius: 8,
                        padding: "9px 14px",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: !lancForm.produtoId || !lancForm.quantidade ? "not-allowed" : "pointer",
                        height: 40,
                        whiteSpace: "nowrap",
                      }}
                    >
                      <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11, marginRight: 6 }} />
                      Adicionar
                    </button>
                  </div>

                  {(() => {
                    const repetida = notaJaLancadaNaTela(lancForm.nrDoc);
                    return repetida ? (
                      <p role="alert" style={{ margin: "6px 0 0", fontSize: 12, fontWeight: 600, color: "#b91c1c" }}>
                        {mensagemNotaDaTela(repetida, lancForm.nrDoc)}
                      </p>
                    ) : null;
                  })()}

                  {lancItems.length > 0 ? (
                    // Lista dos produtos já adicionados. Com muitos itens só esta
                    // lista rola — o resto do formulário continua à vista.
                    <div style={{ marginTop: 10, borderTop: "1px solid #f3f4f6", maxHeight: 132, overflowY: "auto" }}>
                      {lancItems.map((item, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 10,
                            padding: "6px 0",
                            borderBottom: "1px solid #f9fafb",
                          }}
                        >
                          <span style={{ fontSize: 13, color: NAVY }}>
                            <strong>{item.produtoNome}</strong> · {fmtNum(item.quantidade, 0)} × {fmtCurrency(item.preco)}
                            {item.bandeja > 0 && (
                              <span style={{ color: ORANGE }}> · bandeja {fmtCurrency(item.bandeja)}/cx</span>
                            )}
                            {item.nrDoc && <span style={{ color: "#6b7280" }}> · Nº Doc. {item.nrDoc}</span>}
                          </span>
                          <div style={{ display: "flex", gap: 10, alignItems: "center", flexShrink: 0 }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: GREEN }}>
                              {fmtCurrency(item.quantidade * item.preco)}
                            </span>
                            <button
                              onClick={() => removeLancItem(idx)}
                              aria-label="Tirar produto"
                              style={{ background: "none", border: "none", cursor: "pointer", color: PINK, padding: 4 }}
                            >
                              <FontAwesomeIcon icon={faXmark} style={{ fontSize: 14 }} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: "8px 0 0", fontSize: 12, color: "#9ca3af" }}>
                      Escolha o produto, a quantidade e clique em Adicionar. Pode adicionar mais de um.
                    </p>
                  )}
                  <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "baseline", gap: 14, flexWrap: "wrap", marginTop: 8, paddingTop: 8, borderTop: "1.5px solid #e5e7eb" }}>
                    {lancItems.some((i) => i.bandeja > 0) && (
                      <span style={{ fontSize: 12, color: ORANGE }}>
                        Embalagem:{" "}
                        <strong>{fmtCurrency(lancItems.reduce((s, i) => s + i.bandeja * i.quantidade, 0))}</strong>
                      </span>
                    )}
                    <span style={{ fontSize: 13, color: "#6b7280" }}>
                      Total geral
                      <strong style={{ fontSize: 19, color: NAVY, marginLeft: 8 }}>
                        {fmtCurrency(lancItems.reduce((s, i) => s + i.quantidade * i.preco, 0))}
                      </strong>
                    </span>
                  </div>
                </div>

                {lancError && (
                  <div style={{ color: PINK, fontSize: 13, background: "#fee2e2", borderRadius: 8, padding: "8px 12px" }}>
                    {lancError}
                  </div>
                )}
              </div>

              <div className="lanc-m-rodape" style={{ display: "flex", gap: 12, padding: "12px 22px 16px", borderTop: "1px solid #f3f4f6", background: "#fff" }}>
                <button
                  onClick={() => setShowLancModal(false)}
                  style={{
                    flex: 1,
                    background: "#f3f4f6",
                    color: "#374151",
                    border: "none",
                    borderRadius: 8,
                    padding: "12px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveLanc}
                  disabled={savingLanc}
                  style={{
                    flex: 2,
                    background: BLUE,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "12px 0",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {savingLanc ? "Registrando..." : "Registrar lançamento"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMS */}
      <AnimatePresence>
        {deleteTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteTarget(null)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 80,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 14,
                padding: "28px 32px",
                width: 380,
                zIndex: 90,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: "50%",
                  background: "#fee2e2",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 16px",
                }}
              >
                <FontAwesomeIcon
                  icon={faTrash}
                  style={{ fontSize: 24, color: PINK }}
                />
              </div>
              <h3
                style={{
                  fontSize: 17,
                  fontWeight: 700,
                  color: NAVY,
                  margin: "0 0 8px",
                }}
              >
                Excluir Roça?
              </h3>
              <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 24px" }}>
                <strong>{deleteTarget.nome}</strong> será removida
                permanentemente.
              </p>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={() => setDeleteTarget(null)}
                  style={{
                    flex: 1,
                    background: "#f3f4f6",
                    color: "#374151",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  style={{
                    flex: 1,
                    background: PINK,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {deleting ? "Excluindo..." : "Excluir"}
                </button>
              </div>
            </motion.div>
          </>
        )}
        {deleteProdutorTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteProdutorTarget(null)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 80,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 14,
                padding: "28px 32px",
                width: 380,
                zIndex: 90,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: "50%",
                  background: "#fee2e2",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 16px",
                }}
              >
                <FontAwesomeIcon
                  icon={faTrash}
                  style={{ fontSize: 24, color: PINK }}
                />
              </div>
              <h3
                style={{
                  fontSize: 17,
                  fontWeight: 700,
                  color: NAVY,
                  margin: "0 0 8px",
                }}
              >
                Excluir Produtor?
              </h3>
              <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 24px" }}>
                <strong>{deleteProdutorTarget.nome}</strong> será removido.
              </p>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={() => setDeleteProdutorTarget(null)}
                  style={{
                    flex: 1,
                    background: "#f3f4f6",
                    color: "#374151",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteProdutor}
                  disabled={deletingProdutor}
                  style={{
                    flex: 1,
                    background: PINK,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {deletingProdutor ? "Excluindo..." : "Excluir"}
                </button>
              </div>
            </motion.div>
          </>
        )}
        {deleteMeeiroTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteMeeiroTarget(null)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 80,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 14,
                padding: "28px 32px",
                width: 380,
                zIndex: 90,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: "50%",
                  background: "#fee2e2",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 16px",
                }}
              >
                <FontAwesomeIcon
                  icon={faTrash}
                  style={{ fontSize: 24, color: PINK }}
                />
              </div>
              <h3
                style={{
                  fontSize: 17,
                  fontWeight: 700,
                  color: NAVY,
                  margin: "0 0 8px",
                }}
              >
                Excluir Meeiro?
              </h3>
              <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 16px" }}>
                <strong>{deleteMeeiroTarget.nome}</strong> será removido.
              </p>

              {deleteMeeiroMovimento === null ? (
                <p style={{ fontSize: 12, color: "#9ca3af", margin: "0 0 20px" }}>
                  Conferindo lançamentos...
                </p>
              ) : deleteMeeiroMovimento.total > 0 ? (
                <div
                  style={{
                    background: "#fff7ed",
                    border: "1.5px solid #fed7aa",
                    borderRadius: 10,
                    padding: "12px 14px",
                    marginBottom: 16,
                    textAlign: "left",
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#b45309",
                      textTransform: "uppercase",
                      marginBottom: 8,
                    }}
                  >
                    Este meeiro tem movimento
                  </div>
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: 18,
                      fontSize: 12,
                      color: "#374151",
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                    }}
                  >
                    {deleteMeeiroMovimento.pagamentos > 0 && (
                      <li>
                        <strong>{deleteMeeiroMovimento.pagamentos}</strong> pagamento(s) — serão apagados
                      </li>
                    )}
                    {deleteMeeiroMovimento.fechamentos > 0 && (
                      <li>
                        <strong>{deleteMeeiroMovimento.fechamentos}</strong> fechamento(s) — serão apagados
                      </li>
                    )}
                    {deleteMeeiroMovimento.vales > 0 && (
                      <li>
                        <strong>{deleteMeeiroMovimento.vales}</strong> vale(s) — serão apagados
                      </li>
                    )}
                    {deleteMeeiroMovimento.colheitas > 0 && (
                      <li>
                        <strong>{deleteMeeiroMovimento.colheitas}</strong> colheita(s) — continuam registradas, mas sem meeiro
                      </li>
                    )}
                  </ul>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      marginTop: 12,
                      fontSize: 12,
                      color: "#b45309",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={deleteMeeiroCiente}
                      onChange={(e) => setDeleteMeeiroCiente(e.target.checked)}
                      style={{ marginTop: 2, accentColor: PINK, cursor: "pointer" }}
                    />
                    Entendo que isso não pode ser desfeito
                  </label>
                </div>
              ) : (
                <p style={{ fontSize: 12, color: "#9ca3af", margin: "0 0 20px" }}>
                  Nenhum lançamento vinculado.
                </p>
              )}

              {deleteMeeiroError && (
                <p style={{ fontSize: 12, color: PINK, margin: "0 0 12px" }}>
                  {deleteMeeiroError}
                </p>
              )}

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={() => setDeleteMeeiroTarget(null)}
                  style={{
                    flex: 1,
                    background: "#f3f4f6",
                    color: "#374151",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                {(() => {
                  const bloqueado =
                    deletingMeeiro ||
                    deleteMeeiroMovimento === null ||
                    (deleteMeeiroMovimento.total > 0 && !deleteMeeiroCiente);
                  return (
                    <button
                      onClick={handleDeleteMeeiro}
                      disabled={bloqueado}
                      style={{
                        flex: 1,
                        background: PINK,
                        color: "#fff",
                        border: "none",
                        borderRadius: 8,
                        padding: "10px 0",
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: bloqueado ? "not-allowed" : "pointer",
                        opacity: bloqueado ? 0.5 : 1,
                      }}
                    >
                      {deletingMeeiro ? "Excluindo..." : "Excluir"}
                    </button>
                  );
                })()}
              </div>
            </motion.div>
          </>
        )}
        {deleteProdutoTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteProdutoTarget(null)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 80,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
              exit={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
              style={{
                position: "fixed",
                top: "50%",
                left: "50%",
                background: "#fff",
                borderRadius: 14,
                padding: "28px 32px",
                width: 380,
                zIndex: 90,
                boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: "50%",
                  background: "#fee2e2",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 16px",
                }}
              >
                <FontAwesomeIcon
                  icon={faTrash}
                  style={{ fontSize: 24, color: PINK }}
                />
              </div>
              <h3
                style={{
                  fontSize: 17,
                  fontWeight: 700,
                  color: NAVY,
                  margin: "0 0 8px",
                }}
              >
                Excluir Produto?
              </h3>
              <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 24px" }}>
                <strong>{deleteProdutoTarget.nome}</strong> será removido.
              </p>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={() => setDeleteProdutoTarget(null)}
                  style={{
                    flex: 1,
                    background: "#f3f4f6",
                    color: "#374151",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteProduto}
                  style={{
                    flex: 1,
                    background: PINK,
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Excluir
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* SLIDE-OVER DETALHE ROCA */}
      <AnimatePresence>
        {selected && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.35 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelected(null)}
              style={{
                position: "fixed",
                inset: 0,
                background: "#000",
                zIndex: 40,
              }}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              style={{
                position: "fixed",
                right: 0,
                top: 0,
                bottom: 0,
                width: 480,
                background: "#fff",
                zIndex: 50,
                display: "flex",
                flexDirection: "column",
                boxShadow: "-4px 0 24px rgba(0,0,0,0.12)",
              }}
            >
              <div
                style={{
                  padding: "20px 24px",
                  borderBottom: "1px solid #e5e7eb",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  background: NAVY,
                }}
              >
                <div>
                  <h2
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      color: "#fff",
                      margin: 0,
                    }}
                  >
                    {selected.nome}
                  </h2>
                  <div style={{ fontSize: 12, color: "#93c5fd", marginTop: 4 }}>
                    {selected.codigo} · {selected.produtor?.nome ?? "—"}
                  </div>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  style={{
                    background: "rgba(255,255,255,0.15)",
                    border: "none",
                    borderRadius: 8,
                    padding: 8,
                    cursor: "pointer",
                    color: "#fff",
                  }}
                >
                  <FontAwesomeIcon icon={faXmark} style={{ fontSize: 18 }} />
                </button>
              </div>
              <div
                style={{
                  padding: "16px 24px",
                  borderBottom: "1px solid #f3f4f6",
                }}
              >
                <div className="grid-2">
                  {[
                    {
                      label: "Localização",
                      value: selected.localizacao ?? "—",
                    },
                    {
                      label: "Mudas",
                      value:
                        selected.mudasPlantadas != null
                          ? String(selected.mudasPlantadas)
                          : "—",
                    },
                    {
                      label: "Data Plantio",
                      value: fmtDate(selected.dataPlantio),
                    },
                    {
                      label: "Início Colheita",
                      value: fmtDate(selected.dataColheita),
                    },
                  ].map(({ label, value }) => (
                    <div
                      key={label}
                      style={{
                        background: "#f8fafc",
                        borderRadius: 8,
                        padding: "10px 14px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11,
                          color: "#9ca3af",
                          fontWeight: 600,
                          textTransform: "uppercase",
                        }}
                      >
                        {label}
                      </div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: NAVY,
                          marginTop: 2,
                        }}
                      >
                        {value}
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
                  <button
                    onClick={() => openEdit(selected)}
                    style={{
                      flex: 1,
                      background: NAVY,
                      color: "#fff",
                      border: "none",
                      borderRadius: 8,
                      padding: "9px 0",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <FontAwesomeIcon
                      icon={faPenToSquare}
                      style={{ fontSize: 14 }}
                    />{" "}
                    Editar Roça
                  </button>
                  <button
                    onClick={() => setDeleteTarget(selected)}
                    style={{
                      background: "#fee2e2",
                      color: PINK,
                      border: "none",
                      borderRadius: 8,
                      padding: "9px 16px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <FontAwesomeIcon icon={faTrash} style={{ fontSize: 14 }} />
                  </button>
                </div>
              </div>
              <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px" }}>
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1.5px dashed #d1d5db",
                    borderRadius: 10,
                    padding: 16,
                    marginBottom: 20,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: NAVY,
                      margin: "0 0 12px",
                    }}
                  >
                    + Adicionar Registro
                  </h3>
                  <div className="grid-2" style={{ gap: 8, marginBottom: 8 }}>
                    <input
                      type="date"
                      value={regForm.data}
                      onChange={(e) =>
                        setRegForm((f) => ({ ...f, data: e.target.value }))
                      }
                      style={inputStyle}
                    />
                    <select
                      value={regForm.tipo}
                      onChange={(e) =>
                        setRegForm((f) => ({ ...f, tipo: e.target.value }))
                      }
                      style={inputStyle}
                    >
                      {Object.entries(TIPO_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    value={regForm.descricao}
                    onChange={(e) =>
                      setRegForm((f) => ({ ...f, descricao: e.target.value }))
                    }
                    placeholder="Descrição"
                    style={{ ...inputStyle, marginBottom: 8 }}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={regForm.custo}
                      onChange={(e) =>
                        setRegForm((f) => ({ ...f, custo: e.target.value }))
                      }
                      placeholder="Custo (R$)"
                      style={inputStyle}
                    />
                    <button
                      onClick={handleAddRegistro}
                      disabled={savingReg}
                      style={{
                        background: GREEN,
                        color: "#fff",
                        border: "none",
                        borderRadius: 8,
                        padding: "9px 16px",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {savingReg ? "..." : "+"}
                    </button>
                  </div>
                  {regError && (
                    <div style={{ color: PINK, fontSize: 12, marginTop: 8 }}>
                      {regError}
                    </div>
                  )}
                </div>
                <h3
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: NAVY,
                    margin: "0 0 12px",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <FontAwesomeIcon
                    icon={faClipboardList}
                    style={{ fontSize: 14 }}
                  />{" "}
                  Histórico ({selected.registros.length})
                </h3>
                {selected.registros.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "24px 0",
                      color: "#9ca3af",
                      fontSize: 13,
                      border: "1px dashed #e5e7eb",
                      borderRadius: 8,
                    }}
                  >
                    Nenhum registro ainda.
                  </div>
                ) : (
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    {selected.registros.map((reg) => (
                      <div
                        key={reg.id}
                        style={{
                          background: "#fff",
                          border: "1px solid #e5e7eb",
                          borderRadius: 8,
                          padding: "12px 14px",
                          borderLeft: `3px solid ${TIPO_COLORS[reg.tipo] ?? "#8b9dc3"}`,
                          display: "flex",
                          justifyContent: "space-between",
                        }}
                      >
                        <div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              marginBottom: 4,
                            }}
                          >
                            <span
                              style={{
                                background:
                                  (TIPO_COLORS[reg.tipo] ?? "#8b9dc3") + "18",
                                color: TIPO_COLORS[reg.tipo] ?? "#8b9dc3",
                                padding: "2px 8px",
                                borderRadius: 10,
                                fontSize: 11,
                                fontWeight: 600,
                              }}
                            >
                              {TIPO_LABELS[reg.tipo] ?? reg.tipo}
                            </span>
                            <span
                              style={{
                                fontSize: 11,
                                color: "#9ca3af",
                                display: "flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              <FontAwesomeIcon
                                icon={faCalendarDays}
                                style={{ fontSize: 11 }}
                              />
                              {fmtDate(reg.data)}
                            </span>
                          </div>
                          <div style={{ fontSize: 13, color: "#374151" }}>
                            {reg.descricao}
                          </div>
                          {reg.custo > 0 && (
                            <div
                              style={{
                                fontSize: 12,
                                color: ORANGE,
                                fontWeight: 600,
                                marginTop: 2,
                              }}
                            >
                              {fmtCurrency(reg.custo)}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => handleDeleteRegistro(reg.id)}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            color: "#d1d5db",
                            padding: 4,
                          }}
                        >
                          <FontAwesomeIcon
                            icon={faXmark}
                            style={{ fontSize: 13 }}
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Relatório de fechamentos — escolhe a pessoa e o período.
          Serve às duas abas: o tipo define de onde vem a lista de nomes e
          para qual tela de seleção o botão leva. */}
      <AnimatePresence>
        {relFechTipo && (() => {
          const opcoes =
            relFechTipo === "meeiro"
              ? parceirosState.map((p) => ({
                  id: p.id,
                  nome: p.nome,
                  sub: p.produtorNome ? `Meeiro de ${p.produtorNome}` : "",
                }))
              : produtoresState.map((p) => ({
                  id: p.id,
                  nome: p.nome,
                  sub: p.codigo ? `Código ${p.codigo}` : "",
                }));
          const filtradas = opcoes.filter((o) =>
            o.nome.toLowerCase().includes(relFechBusca.trim().toLowerCase()),
          );
          const periodoIncompleto =
            (relFechInicio && !relFechFim) || (!relFechInicio && relFechFim);

          function verFechamentos() {
            if (!relFechId || periodoIncompleto) return;
            const base =
              relFechTipo === "meeiro" ? "/relatorios/meeiro" : "/relatorios/produtor";
            const p = new URLSearchParams();
            if (relFechInicio && relFechFim) {
              p.set("dataInicio", relFechInicio);
              p.set("dataFim", relFechFim);
            }
            const qs = p.toString();
            setRelFechTipo(null);
            router.push(`${base}/${relFechId}${qs ? `?${qs}` : ""}`);
          }

          return (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setRelFechTipo(null)}
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(0,0,0,0.35)",
                  zIndex: 40,
                }}
              />
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingLeft: "var(--sidebar-w, 248px)",
                  zIndex: 50,
                  pointerEvents: "none",
                }}
              >
                <motion.div
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 40 }}
                  style={{
                    width: 520,
                    maxHeight: "90vh",
                    overflowY: "auto",
                    background: "#fff",
                    borderRadius: 16,
                    padding: "28px 32px",
                    boxShadow: "0 8px 40px rgba(0,0,0,0.18)",
                    pointerEvents: "auto",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 4,
                    }}
                  >
                    <h2 style={{ fontSize: 18, fontWeight: 700, color: NAVY, margin: 0 }}>
                      Relatório de fechamentos
                    </h2>
                    <button
                      onClick={() => setRelFechTipo(null)}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: "#9ca3af",
                        padding: 4,
                      }}
                    >
                      <FontAwesomeIcon icon={faXmark} style={{ fontSize: 18 }} />
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 18 }}>
                    Busque o {relFechTipo === "meeiro" ? "meeiro" : "produtor"} e,
                    se quiser, limite o período. Na tela seguinte você marca quais
                    fechamentos entram no PDF.
                  </div>

                  <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 5px", fontWeight: 500 }}>
                    {relFechTipo === "meeiro" ? "Meeiro" : "Produtor"}
                  </p>
                  <div style={{ position: "relative", marginBottom: 10 }}>
                    <FontAwesomeIcon
                      icon={faMagnifyingGlass}
                      style={{
                        position: "absolute",
                        left: 10,
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: "#9ca3af",
                        fontSize: 13,
                        pointerEvents: "none",
                      }}
                    />
                    <input
                      type="text"
                      autoFocus
                      placeholder={`Buscar por ${relFechTipo === "meeiro" ? "meeiro" : "produtor"}...`}
                      value={relFechBusca}
                      onChange={(e) => setRelFechBusca(e.target.value)}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        paddingLeft: 32,
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      maxHeight: 220,
                      overflowY: "auto",
                      border: "1.5px solid #e5e7eb",
                      borderRadius: 10,
                      marginBottom: 18,
                    }}
                  >
                    {filtradas.length === 0 ? (
                      <div style={{ padding: "18px 14px", fontSize: 13, color: "#9ca3af", textAlign: "center" }}>
                        Nenhum nome encontrado.
                      </div>
                    ) : (
                      filtradas.map((o) => {
                        const sel = relFechId === o.id;
                        return (
                          <button
                            key={o.id}
                            onClick={() => setRelFechId(o.id)}
                            style={{
                              display: "block",
                              width: "100%",
                              textAlign: "left",
                              padding: "10px 14px",
                              background: sel ? `${NAVY}0d` : "none",
                              border: "none",
                              borderLeft: `3px solid ${sel ? NAVY : "transparent"}`,
                              borderBottom: "1px solid #f3f4f6",
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            <div style={{ fontSize: 13, fontWeight: sel ? 700 : 500, color: NAVY }}>
                              {o.nome}
                            </div>
                            {o.sub && (
                              <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>
                                {o.sub}
                              </div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 5px", fontWeight: 500 }}>
                    Período (opcional)
                  </p>
                  <div style={{ display: "flex", gap: 10, marginBottom: 6 }}>
                    <input
                      type="date"
                      value={relFechInicio}
                      onChange={(e) => setRelFechInicio(e.target.value)}
                      style={{ ...inputStyle, flex: 1, boxSizing: "border-box" }}
                    />
                    <input
                      type="date"
                      value={relFechFim}
                      onChange={(e) => setRelFechFim(e.target.value)}
                      style={{ ...inputStyle, flex: 1, boxSizing: "border-box" }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: periodoIncompleto ? PINK : "#9ca3af", marginBottom: 20 }}>
                    {periodoIncompleto
                      ? "Preencha as duas datas ou deixe as duas em branco."
                      : "Em branco traz todos os fechamentos. O filtro é pela data de pagamento."}
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                    <button
                      onClick={() => setRelFechTipo(null)}
                      style={{
                        background: "#f3f4f6",
                        color: "#374151",
                        border: "none",
                        borderRadius: 8,
                        padding: "10px 18px",
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={verFechamentos}
                      disabled={!relFechId || !!periodoIncompleto}
                      style={{
                        background: !relFechId || periodoIncompleto ? "#e5e7eb" : NAVY,
                        color: !relFechId || periodoIncompleto ? "#9ca3af" : "#fff",
                        border: "none",
                        borderRadius: 8,
                        padding: "10px 20px",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: !relFechId || periodoIncompleto ? "not-allowed" : "pointer",
                        fontFamily: "inherit",
                        display: "flex",
                        alignItems: "center",
                        gap: 7,
                      }}
                    >
                      <FontAwesomeIcon icon={faFileLines} style={{ fontSize: 13 }} />
                      Ver fechamentos
                    </button>
                  </div>
                </motion.div>
              </div>
            </>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
