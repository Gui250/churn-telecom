"""API do case de churn.

Lê os arquivos gerados por analise.py e responde ao painel. Documentação interativa em /api/v1/docs.
"""
import json
import math
import warnings
from enum import StrEnum
from pathlib import Path
from typing import Annotated, Literal

import pandas as pd
from fastapi import APIRouter, FastAPI, Query, Response
from pydantic import BaseModel, Field, model_validator

import telco

PASTA = Path(__file__).parent / "dados"
# Meses de casa: faixas do filtro e faixas (mais finas) dos gráficos
FILTRO_FAIXA = {"0-12": (0, 12), "13-24": (13, 24), "25-48": (25, 48), "49-72": (49, 72)}
FAIXAS = ["0-6", "7-12", "13-24", "25-48", "49-72"]

# Filtro sem clientes é uma resposta normal do painel, não precisa virar aviso no log
warnings.filterwarnings("ignore", message="Nenhum cliente atende")

# Carregados uma vez, quando o servidor inicia
BASE = telco.carregar(PASTA / "base.csv")
BASE["faixa"] = pd.cut(BASE["tenure"], [-1, 6, 12, 24, 48, 72], labels=FAIXAS)
RESULTADOS = json.loads((PASTA / "resultados.json").read_text(encoding="utf-8"))
PESOS = RESULTADOS["modelo"]["pesos"]


# ------------------------------------------------------------------ valores aceitos

class Contrato(StrEnum):
    mensal = "Month-to-month"
    um_ano = "One year"
    dois_anos = "Two year"


class Internet(StrEnum):
    dsl = "DSL"
    fibra = "Fiber optic"
    nenhuma = "No"


class Pagamento(StrEnum):
    debito = "Bank transfer (automatic)"
    cartao = "Credit card (automatic)"
    cheque_eletronico = "Electronic check"
    cheque_correio = "Mailed check"


Faixa = Literal["0-12", "13-24", "25-48", "49-72"]
Dimensao = Literal["Contract", "faixa", "InternetService", "PaymentMethod", "TechSupport", "OnlineSecurity"]


# ------------------------------------------------------------------ respostas

class Qualidade(BaseModel):
    clientes: int
    colunas: int
    nulos_tratados: int
    ids_repetidos: int
    perfis_identicos: int
    outliers: int


class Grupo(BaseModel):
    categoria: str
    clientes: int
    cancelados: int
    churn_pct: float


class Segmento(BaseModel):
    clientes: int
    cancelados: int
    churn_pct: float | None = Field(description="Vazio quando nenhum cliente atende aos filtros")
    base_pct: float = Field(description="Participação do segmento na base")
    grupos: dict[Dimensao, list[Grupo]]


class Relacao(BaseModel):
    variavel: str
    publico: str
    clientes: int
    medida: str
    forca: float


class LinhaComparacao(BaseModel):
    modelo: str
    auc: float
    auc_desvio: float
    ap: float


class Teste(BaseModel):
    clientes: int
    cancelaram: int
    auc: float
    auc_min: float
    auc_max: float
    ap: float
    brier: float


class RegraSimples(BaseModel):
    marcados: int
    acertos: int
    acertos_modelo: int


class PorCorte(BaseModel):
    corte: float
    marcados: int
    acertos: int


class Decimo(BaseModel):
    decimo: int
    previsto: float
    real: float


class Efeito(BaseModel):
    variavel: str
    razao: float
    minimo: float
    maximo: float


class Modelo(BaseModel):
    comparacao: list[LinhaComparacao]
    escolhido: str
    corte: float
    teste: Teste
    regra_simples: RegraSimples
    por_corte: list[PorCorte]
    decimos: list[Decimo]
    efeitos: list[Efeito]


class Cliente(BaseModel):
    """Perfil do cliente simulado."""
    tenure: Annotated[int, Field(ge=0, le=72, description="Meses de casa; a base vai até 72")]
    contrato: Contrato
    internet: Internet
    pagamento: Pagamento
    homem: bool = False
    idoso: bool = False
    parceiro: bool = False
    dependentes: bool = False
    telefone: bool = True
    varias_linhas: bool = False
    seguranca: bool = False
    backup: bool = False
    protecao: bool = False
    suporte: bool = False
    tv: bool = False
    filmes: bool = False
    fatura_digital: bool = False

    @model_validator(mode="after")
    def coerente(self):
        # As mesmas regras lógicas que a base respeita
        if self.internet == Internet.nenhuma and any((self.seguranca, self.backup, self.protecao, self.suporte, self.tv, self.filmes)):
            raise ValueError("Os serviços adicionais exigem internet.")
        if self.varias_linhas and not self.telefone:
            raise ValueError("Várias linhas exigem telefone.")
        return self

    def colunas(self) -> dict[str, float]:
        """Traduz o perfil para as colunas do modelo, com o mesmo preparo usado no treino."""
        return {
            "tenure": (self.tenure - PESOS["tenure_media"]) / PESOS["tenure_desvio"],
            "Partner_Yes": self.parceiro, "Dependents_Yes": self.dependentes, "PhoneService_Yes": self.telefone,
            "MultipleLines_Yes": self.varias_linhas, "OnlineSecurity_Yes": self.seguranca, "OnlineBackup_Yes": self.backup,
            "DeviceProtection_Yes": self.protecao, "TechSupport_Yes": self.suporte, "StreamingTV_Yes": self.tv,
            "StreamingMovies_Yes": self.filmes, "PaperlessBilling_Yes": self.fatura_digital, "gender_Male": self.homem,
            "Contract_One year": self.contrato == Contrato.um_ano, "Contract_Two year": self.contrato == Contrato.dois_anos,
            "InternetService_Fiber optic": self.internet == Internet.fibra, "InternetService_No": self.internet == Internet.nenhuma,
            "PaymentMethod_Bank transfer (automatic)": self.pagamento == Pagamento.debito,
            "PaymentMethod_Credit card (automatic)": self.pagamento == Pagamento.cartao,
            "PaymentMethod_Electronic check": self.pagamento == Pagamento.cheque_eletronico, "SeniorCitizen": self.idoso,
        }


class Fator(BaseModel):
    variavel: str
    efeito: float = Field(description="Peso frente ao cliente médio: positivo aumenta o risco, negativo reduz")


class Previsao(BaseModel):
    probabilidade: float
    corte: float
    em_risco: bool
    fatores: list[Fator]


# ------------------------------------------------------------------ rotas

def _cache(resposta: Response) -> None:
    # Os dados só mudam quando há nova publicação
    resposta.headers["Cache-Control"] = "public, max-age=300, s-maxage=86400"


router = APIRouter(prefix="/api/v1")


@router.get("/qualidade", tags=["dados"])
def ver_qualidade(resposta: Response) -> Qualidade:
    """Resultado da checagem de nulos, repetidos e outliers."""
    _cache(resposta)
    return Qualidade(**RESULTADOS["qualidade"])


@router.get("/relacoes", tags=["dados"])
def ver_relacoes(resposta: Response) -> list[Relacao]:
    """Força da relação de cada coluna com o churn, de 0 a 1."""
    _cache(resposta)
    return [Relacao(**r) for r in RESULTADOS["relacoes"]]


@router.get("/segmento", tags=["dados"])
def ver_segmento(
    resposta: Response,
    contrato: Annotated[Contrato | None, Query()] = None,
    internet: Annotated[Internet | None, Query()] = None,
    faixa: Annotated[Faixa | None, Query(description="Meses de casa")] = None,
) -> Segmento:
    """Churn dos clientes que atendem aos filtros, no total e por categoria."""
    _cache(resposta)
    filtros = {"Contract": contrato, "InternetService": internet, "tenure": FILTRO_FAIXA.get(faixa)}
    filtros = {c: v for c, v in filtros.items() if v is not None}
    parte = telco.filtrar(BASE, **filtros)
    if parte.empty:
        return Segmento(clientes=0, cancelados=0, churn_pct=None, base_pct=0, grupos={})
    grupos = {}
    for d in Dimensao.__args__:
        t = telco.resumo(parte, d)
        grupos[d] = [Grupo(categoria=str(i), clientes=l.clientes, cancelados=l.cancelados, churn_pct=l.churn_pct) for i, l in t.iterrows()]
    cancelados = int(parte["Churn"].eq("Yes").sum())
    return Segmento(clientes=len(parte), cancelados=cancelados, churn_pct=round(cancelados / len(parte) * 100, 1),
                    base_pct=round(len(parte) / len(BASE) * 100, 1), grupos=grupos)


@router.get("/modelo", tags=["modelo"])
def ver_modelo(resposta: Response) -> Modelo:
    """Comparação dos modelos, desempenho no teste e peso de cada característica."""
    _cache(resposta)
    return Modelo(**RESULTADOS["modelo"])


@router.post("/prever", tags=["modelo"])
def prever(cliente: Cliente) -> Previsao:
    """Probabilidade de cancelamento de um perfil e o que mais pesou nela."""
    x, coef = cliente.colunas(), PESOS["coeficientes"]
    z = PESOS["intercepto"] + sum(coef[c] * float(v) for c, v in x.items())
    p = 1 / (1 + math.exp(-z))
    # Diferença frente ao cliente médio do treino. Categorias da mesma pergunta são somadas em um fator só.
    efeitos: dict[str, float] = {}
    for c, v in x.items():
        nome = c.split("_")[0]
        efeitos[nome] = efeitos.get(nome, 0) + coef[c] * (float(v) - PESOS["medias"][c])
    fatores = sorted((Fator(variavel=n, efeito=round(e, 3)) for n, e in efeitos.items()), key=lambda f: -abs(f.efeito))
    corte = RESULTADOS["modelo"]["corte"]
    return Previsao(probabilidade=round(p, 4), corte=corte, em_risco=p >= corte, fatores=fatores[:6])


app = FastAPI(title="Case de churn", version="1.0.0", docs_url="/api/v1/docs", redoc_url=None, openapi_url="/api/v1/openapi.json")
app.include_router(router)
