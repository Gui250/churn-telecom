import type { Dimensao } from "./api"

export const num = (v: number) => v.toLocaleString("pt-BR")
export const pct = (v: number, casas = 1) =>
  `${v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`
export const dec = (v: number, casas = 2) =>
  v.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })

export const DIMENSOES: Record<Dimensao, string> = {
  Contract: "Contrato",
  faixa: "Tempo de casa",
  InternetService: "Internet",
  PaymentMethod: "Pagamento",
  TechSupport: "Suporte técnico",
  OnlineSecurity: "Segurança online",
}

const CATEGORIAS: Record<string, string> = {
  "Month-to-month": "Mensal",
  "One year": "Um ano",
  "Two year": "Dois anos",
  "Fiber optic": "Fibra",
  DSL: "DSL",
  "Electronic check": "Cheque eletrônico",
  "Mailed check": "Cheque pelo correio",
  "Bank transfer (automatic)": "Débito automático",
  "Credit card (automatic)": "Cartão automático",
  "0-6": "Até 6 meses",
  "7-12": "7 a 12 meses",
  "13-24": "13 a 24 meses",
  "25-48": "25 a 48 meses",
  "49-72": "49 a 72 meses",
  Yes: "Com",
  "No internet service": "Sem internet",
}

export function categoria(dimensao: Dimensao, valor: string) {
  if (valor === "No")
    return dimensao === "InternetService" ? "Sem internet" : "Sem"
  return CATEGORIAS[valor] ?? valor
}

export const COLUNAS: Record<string, string> = {
  Contract: "Contrato",
  tenure: "Tempo de casa",
  InternetService: "Tipo de internet",
  PaymentMethod: "Forma de pagamento",
  OnlineSecurity: "Segurança online",
  TechSupport: "Suporte técnico",
  TotalCharges: "Total já cobrado",
  OnlineBackup: "Backup online",
  MonthlyCharges: "Mensalidade",
  PaperlessBilling: "Fatura digital",
  DeviceProtection: "Proteção do aparelho",
  Dependents: "Tem dependentes",
  SeniorCitizen: "Idoso",
  Partner: "Tem parceiro(a)",
  MultipleLines: "Várias linhas",
  StreamingMovies: "Streaming de filmes",
  StreamingTV: "Streaming de TV",
  PhoneService: "Telefone",
  gender: "Gênero",
}

export const EFEITOS: Record<string, string> = {
  "InternetService_Fiber optic": "Fibra",
  PaperlessBilling_Yes: "Fatura digital",
  MultipleLines_Yes: "Várias linhas",
  StreamingTV_Yes: "Streaming de TV",
  StreamingMovies_Yes: "Streaming de filmes",
  "PaymentMethod_Electronic check": "Cheque eletrônico",
  SeniorCitizen: "Idoso",
  gender_Male: "Homem",
  Partner_Yes: "Tem parceiro(a)",
  DeviceProtection_Yes: "Proteção do aparelho",
  "PaymentMethod_Bank transfer (automatic)": "Débito automático",
  OnlineBackup_Yes: "Backup online",
  "PaymentMethod_Credit card (automatic)": "Cartão automático",
  Dependents_Yes: "Tem dependentes",
  TechSupport_Yes: "Suporte técnico",
  OnlineSecurity_Yes: "Segurança online",
  tenure: "Mais 12 meses de casa",
  PhoneService_Yes: "Telefone",
  "Contract_One year": "Contrato de um ano",
  InternetService_No: "Sem internet",
  "Contract_Two year": "Contrato de dois anos",
}
