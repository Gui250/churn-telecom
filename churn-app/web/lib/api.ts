export type Filtros = { contrato?: string; internet?: string; faixa?: string }
export type Dimensao =
  | "Contract"
  | "faixa"
  | "InternetService"
  | "PaymentMethod"
  | "TechSupport"
  | "OnlineSecurity"
export type Grupo = {
  categoria: string
  clientes: number
  cancelados: number
  churn_pct: number
}
export type Segmento = {
  clientes: number
  cancelados: number
  churn_pct: number | null
  base_pct: number
  grupos: Partial<Record<Dimensao, Grupo[]>>
}
export type Qualidade = {
  clientes: number
  colunas: number
  nulos_tratados: number
  ids_repetidos: number
  perfis_identicos: number
  outliers: number
}
export type Relacao = {
  variavel: string
  publico: string
  clientes: number
  medida: string
  forca: number
}
export type Modelo = {
  comparacao: { modelo: string; auc: number; auc_desvio: number; ap: number }[]
  escolhido: string
  corte: number
  teste: {
    clientes: number
    cancelaram: number
    auc: number
    auc_min: number
    auc_max: number
    ap: number
    brier: number
  }
  regra_simples: { marcados: number; acertos: number; acertos_modelo: number }
  por_corte: { corte: number; marcados: number; acertos: number }[]
  decimos: { decimo: number; previsto: number; real: number }[]
  efeitos: { variavel: string; razao: number; minimo: number; maximo: number }[]
}
export type Cliente = {
  tenure: number
  contrato: string
  internet: string
  pagamento: string
  homem: boolean
  idoso: boolean
  parceiro: boolean
  dependentes: boolean
  telefone: boolean
  varias_linhas: boolean
  seguranca: boolean
  backup: boolean
  protecao: boolean
  suporte: boolean
  tv: boolean
  filmes: boolean
  fatura_digital: boolean
}
export type Previsao = {
  probabilidade: number
  corte: number
  em_risco: boolean
  fatores: { variavel: string; efeito: number }[]
}

// No servidor a chamada vai direto à API; no navegador, pelo mesmo endereço do site
const BASE =
  typeof window === "undefined"
    ? (process.env.BACKEND_INTERNAL_URL ?? "http://127.0.0.1:8000")
    : ""

export async function api<T>(
  caminho: string,
  opcoes?: RequestInit
): Promise<T> {
  const url = BASE ? new URL(`/api/v1/${caminho}`, BASE) : `/api/v1/${caminho}`
  const r = await fetch(url, opcoes)
  if (!r.ok) throw new Error(`A API respondeu ${r.status} em ${caminho}`)
  return r.json()
}

export function buscarSegmento(filtros: Filtros, signal?: AbortSignal) {
  const q = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => v) as [string, string][]
  )
  return api<Segmento>(q.size ? `segmento?${q}` : "segmento", { signal })
}
