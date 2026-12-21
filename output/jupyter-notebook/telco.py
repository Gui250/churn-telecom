"""Carga validada, filtros e relações entre colunas da base Telco Customer Churn.

    import telco
    df = telco.carregar("telco-churn-tratado.csv")
    telco.filtrar(df, Contract="Month-to-month", tenure=(0, 12))
    telco.resumo(df, "Contract")
    telco.relacoes(df, alvo="Churn")
"""
from __future__ import annotations

import difflib
import itertools
import warnings
from pathlib import Path

import numpy as np
import pandas as pd

NUMERICAS = ["tenure", "MonthlyCharges", "TotalCharges"]
ADICIONAIS = ["OnlineSecurity", "OnlineBackup", "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies"]

# Categorias existentes no arquivo original. Qualquer valor fora daqui é tratado como erro.
_SIM_NAO = ["No", "Yes"]
DOMINIO = {
    "gender": ["Female", "Male"], "SeniorCitizen": [0, 1], "Partner": _SIM_NAO, "Dependents": _SIM_NAO,
    "PhoneService": _SIM_NAO, "MultipleLines": ["No", "Yes", "No phone service"],
    "InternetService": ["DSL", "Fiber optic", "No"],
    **{c: ["No", "Yes", "No internet service"] for c in ADICIONAIS},
    "Contract": ["Month-to-month", "One year", "Two year"], "PaperlessBilling": _SIM_NAO,
    "PaymentMethod": ["Bank transfer (automatic)", "Credit card (automatic)", "Electronic check", "Mailed check"],
    "Churn": _SIM_NAO,
}
COLUNAS = ["customerID", *DOMINIO, *NUMERICAS]


class ErroTelco(ValueError):
    """Base de todos os erros deste módulo."""


class ErroArquivo(ErroTelco):
    """O arquivo não existe ou não pode ser lido."""


class ErroDados(ErroTelco):
    """O conteúdo do arquivo viola uma regra da base."""


class ErroConsulta(ErroTelco):
    """Coluna, valor ou faixa inválidos em um filtro ou relação."""


# ---------------------------------------------------------------- carga

def _exemplos(ids: pd.Series) -> str:
    return ", ".join(ids.astype(str).head(5))


def carregar(caminho: str | Path) -> pd.DataFrame:
    """Lê o CSV (original ou tratado), valida e devolve com os tipos corretos.

    TotalCharges vazio vira 0 somente quando tenure = 0; em outro caso, gera ErroDados.
    """
    caminho = Path(caminho)
    if not caminho.is_file():
        raise ErroArquivo(f"Arquivo não encontrado: {caminho}")
    try:
        df = pd.read_csv(caminho, dtype=str, keep_default_na=False)
    except pd.errors.EmptyDataError as e:
        raise ErroArquivo(f"Arquivo vazio: {caminho}") from e
    except (pd.errors.ParserError, UnicodeDecodeError, PermissionError) as e:
        raise ErroArquivo(f"Não foi possível ler {caminho}: {e}") from e

    faltam = [c for c in COLUNAS if c not in df.columns]
    if faltam:
        raise ErroDados(f"Colunas ausentes: {faltam}")
    if df.empty:
        raise ErroDados("O arquivo tem cabeçalho, mas nenhuma linha.")
    # Linha com menos campos que o cabeçalho vira NaN; aqui passa a ser vazio e cai nas regras abaixo.
    df = df.fillna("").apply(lambda s: s.str.strip())

    ids = df["customerID"]
    if ids.eq("").any():
        raise ErroDados(f"{ids.eq('').sum()} linha(s) sem customerID.")
    if ids.duplicated().any():
        raise ErroDados(f"customerID repetido: {_exemplos(ids[ids.duplicated()])}")

    for c in NUMERICAS:
        num = pd.to_numeric(df[c], errors="coerce").replace([np.inf, -np.inf], np.nan)
        vazio = df[c].eq("")
        invalido = num.isna() & ~vazio
        if invalido.any():
            raise ErroDados(f"{c}: valor não numérico {df.loc[invalido, c].unique()[:3].tolist()} em {_exemplos(ids[invalido])}")
        if (num < 0).any():
            raise ErroDados(f"{c}: valor negativo em {_exemplos(ids[num < 0])}")
        if vazio.any():
            # tenure vem antes de TotalCharges em NUMERICAS, então já está convertido aqui.
            preenchivel = vazio & df["tenure"].eq(0) if c == "TotalCharges" else vazio & False
            if (vazio & ~preenchivel).any():
                raise ErroDados(f"{c}: vazio sem regra de preenchimento em {_exemplos(ids[vazio & ~preenchivel])}")
            num = num.mask(preenchivel, 0.0)
            warnings.warn(f"TotalCharges: {preenchivel.sum()} vazio(s) com tenure = 0 preenchido(s) com 0.", stacklevel=2)
        df[c] = num
    if (df["tenure"] % 1 != 0).any():
        raise ErroDados(f"tenure: valor não inteiro em {_exemplos(ids[df['tenure'] % 1 != 0])}")
    df["tenure"] = df["tenure"].astype("int64")

    for c, validos in DOMINIO.items():
        fora = ~df[c].isin([str(v) for v in validos])
        if fora.any():
            raise ErroDados(f"{c}: categoria desconhecida {df.loc[fora, c].unique()[:3].tolist()}. Esperado: {validos}")
        valores = df[c].astype("int64") if c == "SeniorCitizen" else df[c]
        df[c] = pd.Categorical(valores, categories=validos)

    if (df["PhoneService"].eq("No") != df["MultipleLines"].eq("No phone service")).any():
        raise ErroDados("PhoneService e MultipleLines se contradizem.")
    for c in ADICIONAIS:
        if (df["InternetService"].eq("No") != df[c].eq("No internet service")).any():
            raise ErroDados(f"InternetService e {c} se contradizem.")
    return df


# ---------------------------------------------------------------- filtros

def _checar_colunas(df: pd.DataFrame, colunas) -> None:
    for c in colunas:
        if c not in df.columns:
            perto = {x.lower(): x for x in df.columns}
            achado = difflib.get_close_matches(str(c).lower(), perto, n=1)
            dica = f" Você quis dizer '{perto[achado[0]]}'?" if achado else f" Disponíveis: {list(df.columns)}"
            raise ErroConsulta(f"Coluna '{c}' não existe.{dica}")


def _numero(v) -> bool:
    return isinstance(v, (int, float, np.number)) and not isinstance(v, bool) and not pd.isna(v)


def filtrar(df: pd.DataFrame, **condicoes) -> pd.DataFrame:
    """Filtra combinando as condições com E.

    coluna="valor"        igualdade
    coluna=["a", "b"]     qualquer um da lista (OU)
    tenure=(0, 12)        faixa numérica com as duas pontas incluídas; None deixa uma ponta aberta
    """
    _checar_colunas(df, condicoes)
    mascara = pd.Series(True, index=df.index)
    for c, cond in condicoes.items():
        if isinstance(cond, tuple):
            if c not in NUMERICAS:
                raise ErroConsulta(f"{c} é categórica: use um valor ou uma lista, não uma faixa.")
            if len(cond) != 2 or not all(v is None or _numero(v) for v in cond):
                raise ErroConsulta(f"{c}: a faixa deve ser (mínimo, máximo) com números ou None. Recebido: {cond}")
            lo, hi = cond
            if lo is not None and hi is not None and lo > hi:
                raise ErroConsulta(f"{c}: faixa invertida {cond}.")
            if lo is not None:
                mascara &= df[c] >= lo
            if hi is not None:
                mascara &= df[c] <= hi
            continue
        valores = list(cond) if isinstance(cond, (list, set)) else [cond]
        if not valores:
            raise ErroConsulta(f"{c}: lista de valores vazia.")
        if c in NUMERICAS:
            errados = [v for v in valores if not _numero(v)]
            esperado = "números"
        elif c in DOMINIO:
            errados = [v for v in valores if v not in DOMINIO[c]]
            esperado = DOMINIO[c]
        else:
            errados = [v for v in valores if v not in set(df[c])]
            esperado = "um valor existente na coluna"
        if errados:
            raise ErroConsulta(f"{c}: valor inválido {errados}. Esperado: {esperado}")
        mascara &= df[c].isin(valores)
    if not mascara.any():
        warnings.warn(f"Nenhum cliente atende a {condicoes}.", stacklevel=2)
    return df.loc[mascara]


def resumo(df: pd.DataFrame, por: str | list[str], minimo: int = 30) -> pd.DataFrame:
    """Clientes, churn e médias por grupo. 'amostra_pequena' marca grupos com menos de `minimo` clientes."""
    por = [por] if isinstance(por, str) else list(por)
    if not por:
        raise ErroConsulta("Informe ao menos uma coluna para agrupar.")
    _checar_colunas(df, por)
    if df.empty:
        raise ErroConsulta("Não há clientes para resumir: o filtro retornou vazio.")
    if "Churn" in por:
        raise ErroConsulta("Churn já é o resultado medido; agrupe por outra coluna.")
    return (
        df.assign(_churn=df["Churn"].eq("Yes"))
        .groupby(por, observed=True)
        .agg(clientes=("_churn", "size"), cancelados=("_churn", "sum"), churn_pct=("_churn", "mean"),
             mensalidade_media=("MonthlyCharges", "mean"), tenure_medio=("tenure", "mean"))
        .assign(churn_pct=lambda t: t["churn_pct"] * 100, amostra_pequena=lambda t: t["clientes"] < minimo)
        .round({"churn_pct": 1, "mensalidade_media": 2, "tenure_medio": 1})
    )


# ---------------------------------------------------------------- relações

def _cramer(a: pd.Series, b: pd.Series) -> float:
    t = pd.crosstab(a, b).to_numpy(float)
    esperado = t.sum(axis=1, keepdims=True) * t.sum(axis=0) / t.sum()
    return float(np.sqrt(((t - esperado) ** 2 / esperado).sum() / t.sum() / (min(t.shape) - 1)))


def _eta(cat: pd.Series, num: pd.Series) -> float:
    media = num.groupby(cat, observed=True).transform("mean")
    return float(np.sqrt(((media - num.mean()) ** 2).sum() / ((num - num.mean()) ** 2).sum()))


def relacao(df: pd.DataFrame, a: str, b: str) -> dict:
    """Força da relação entre duas colunas, de 0 a 1 (Spearman também informa o sinal).

    Categórica x categórica: V de Cramér. Categórica x numérica: eta. Numérica x numérica: Spearman.
    Adicionais de internet são medidos só entre quem tem internet, e MultipleLines só entre quem tem
    telefone. Sem isso, "No internet service" criaria uma relação artificial.
    """
    _checar_colunas(df, [a, b])
    if a == b:
        raise ErroConsulta("Escolha duas colunas diferentes.")
    if "customerID" in (a, b):
        raise ErroConsulta("customerID é um identificador, não uma característica do cliente.")
    base, publico = df, []
    if {a, b} & set(ADICIONAIS):
        base, publico = base.loc[base["InternetService"].ne("No")], [*publico, "com internet"]
    if "MultipleLines" in (a, b):
        base, publico = base.loc[base["PhoneService"].eq("Yes")], [*publico, "com telefone"]
    saida = {"coluna_a": a, "coluna_b": b, "publico": " e ".join(publico) or "todos", "clientes": len(base)}
    constantes = [c for c in (a, b) if base[c].nunique() < 2]
    if constantes:
        raise ErroConsulta(f"{constantes} tem um único valor no público '{saida['publico']}': não há relação a medir.")
    na, nb = a in NUMERICAS, b in NUMERICAS
    if na and nb:
        r = float(base[a].corr(base[b], method="spearman"))
        return {**saida, "medida": "Spearman", "forca": abs(r), "sinal": "+" if r >= 0 else "-"}
    if na or nb:
        cat, num = (b, a) if na else (a, b)
        return {**saida, "medida": "eta", "forca": _eta(base[cat], base[num]), "sinal": ""}
    return {**saida, "medida": "V de Cramér", "forca": _cramer(base[a], base[b]), "sinal": ""}


def relacoes(df: pd.DataFrame, alvo: str | None = None) -> pd.DataFrame:
    """Todas as relações, da mais forte para a mais fraca. Com `alvo`, só as que envolvem essa coluna.

    Pares impossíveis de medir ficam em resultado.attrs["ignorados"], com o motivo.
    """
    colunas = [c for c in df.columns if c in DOMINIO or c in NUMERICAS]
    if alvo is not None:
        _checar_colunas(df, [alvo])
        pares = [(c, alvo) for c in colunas if c != alvo]
    else:
        pares = list(itertools.combinations(colunas, 2))
    linhas, ignorados = [], {}
    for a, b in pares:
        try:
            linhas.append(relacao(df, a, b))
        except ErroConsulta as e:
            ignorados[(a, b)] = str(e)
    if not linhas:
        raise ErroConsulta(f"Nenhuma relação pôde ser medida. Motivos: {sorted(set(ignorados.values()))}")
    t = pd.DataFrame(linhas).sort_values("forca", ascending=False, ignore_index=True).round({"forca": 3})
    t.attrs["ignorados"] = ignorados
    return t
