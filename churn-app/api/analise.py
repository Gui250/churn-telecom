"""Análise completa do case de churn: da base ao modelo, em um único script.

Etapas: carregar e validar > checar qualidade > medir relações > comparar modelos >
escolher modelo e corte > avaliar no teste > exportar o que a API precisa.

Uso (na pasta api):
    uv run --group treino python analise.py CAMINHO_DO_CSV

Gera em dados/:
    base.csv          base validada, com o ID do cliente trocado por um número sequencial
    resultados.json   métricas, relações e pesos do modelo, lidos pela API
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, precision_recall_curve, roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

import telco

SEMENTE = 42                                   # fixa os sorteios: o resultado se repete a cada execução
PASTA = Path(__file__).parent / "dados"
SIM_NAO = ["Partner", "Dependents", "PhoneService", "MultipleLines", *telco.ADICIONAIS, "PaperlessBilling"]
VARIAS = ["Contract", "InternetService", "PaymentMethod"]
METRICAS = {"auc": "roc_auc", "ap": "average_precision"}


# ------------------------------------------------------------------ qualidade

def qualidade(df: pd.DataFrame) -> dict:
    """Nulos, repetidos e outliers da base já validada."""
    perfil = [c for c in df.columns if c != "customerID"]

    def fora_iqr(s: pd.Series) -> int:
        # Outlier = valor além de 1,5 x o intervalo interquartil
        q1, q3 = s.quantile([.25, .75])
        return int(((s < q1 - 1.5 * (q3 - q1)) | (s > q3 + 1.5 * (q3 - q1))).sum())

    return {
        "clientes": len(df), "colunas": df.shape[1],
        # carregar() só aceita TotalCharges vazio quando tenure = 0, e preenche com 0
        "nulos_tratados": int(df["tenure"].eq(0).sum()),
        "ids_repetidos": int(df["customerID"].duplicated().sum()),
        "perfis_identicos": int(df.duplicated(subset=perfil).sum()),
        "outliers": sum(fora_iqr(df[c]) for c in telco.NUMERICAS),
    }


# ------------------------------------------------------------------ modelo

def montar(modelo) -> Pipeline:
    """Junta o preparo das colunas e o modelo, para o preparo ser ajustado só com dados de treino."""
    preparo = ColumnTransformer([
        # tenure passa a ter média 0 e desvio 1
        ("num", StandardScaler(), ["tenure"]),
        # Yes = 1; "No", "No internet service" e "No phone service" = 0
        ("sim_nao", OneHotEncoder(categories=[["Yes"]] * len(SIM_NAO), handle_unknown="ignore", sparse_output=False), SIM_NAO),
        ("genero", OneHotEncoder(categories=[["Male"]], handle_unknown="ignore", sparse_output=False), ["gender"]),
        # Uma coluna 0/1 por categoria; a que está em `drop` é a referência de comparação
        ("varias", OneHotEncoder(categories=[telco.DOMINIO[c] for c in VARIAS],
                                 drop=["Month-to-month", "DSL", "Mailed check"], sparse_output=False), VARIAS),
        ("idoso", "passthrough", ["SeniorCitizen"]),
    ], verbose_feature_names_out=False)
    return Pipeline([("preparo", preparo), ("modelo", modelo)])


def comparar(X, y, cv) -> tuple[pd.DataFrame, dict]:
    """Testa as configurações de cada modelo por validação cruzada, só no treino."""
    candidatos = {
        "Sem modelo (piso)": (DummyClassifier(strategy="prior"), {}),
        "Regressão logística": (LogisticRegression(max_iter=2000), {"modelo__C": [0.01, 0.1, 1, 10]}),
        "Random forest": (RandomForestClassifier(n_estimators=300, random_state=SEMENTE), {"modelo__min_samples_leaf": [5, 10, 20]}),
        "Gradient boosting": (HistGradientBoostingClassifier(learning_rate=.05, random_state=SEMENTE),
                              {"modelo__max_leaf_nodes": [4, 8, 16], "modelo__max_iter": [100, 200]}),
    }
    buscas, linhas = {}, []
    for nome, (modelo, grade) in candidatos.items():
        b = GridSearchCV(montar(modelo), grade, scoring=METRICAS, refit="auc", cv=cv, n_jobs=4).fit(X, y)
        r, i = b.cv_results_, b.best_index_
        buscas[nome] = b.best_estimator_
        linhas.append({"modelo": nome, "auc": r["mean_test_auc"][i], "auc_desvio": r["std_test_auc"][i], "ap": r["mean_test_ap"][i]})
    return pd.DataFrame(linhas).set_index("modelo"), buscas


def razoes(coef, colunas, desvio_tenure) -> pd.Series:
    """Pesos da regressão como razões de chances; tenure volta para 'a cada 12 meses'."""
    p = pd.Series(coef, index=colunas)
    p["tenure"] *= 12 / desvio_tenure
    return np.exp(p)


def treinar(df: pd.DataFrame) -> dict:
    # Alvo (1 = cancelou) e entradas. As cobranças ficam fora: os serviços contratados já as explicam.
    y = df["Churn"].eq("Yes").astype(int)
    X = df.drop(columns=["customerID", "Churn", "MonthlyCharges", "TotalCharges"]).astype({"SeniorCitizen": int})
    # 20% ficam guardados e só são usados na avaliação final
    X_treino, X_teste, y_treino, y_teste = train_test_split(X, y, test_size=.2, stratify=y, random_state=SEMENTE)
    cv = StratifiedKFold(5, shuffle=True, random_state=SEMENTE)

    # Regra definida antes do teste: vence o maior AUC; a logística fica se estiver a menos de 1 desvio dele
    tabela, buscas = comparar(X_treino, y_treino, cv)
    melhor = tabela["auc"].idxmax()
    if tabela.loc["Regressão logística", "auc"] < tabela.loc[melhor, "auc"] - tabela.loc[melhor, "auc_desvio"]:
        raise SystemExit(f"{melhor} venceu com folga: a API só sabe servir a regressão logística. Reveja a exportação.")
    pipe = buscas["Regressão logística"]

    # Corte de maior F1, medido no treino com previsões de clientes que o modelo não viu
    prob_cv = cross_val_predict(pipe, X_treino, y_treino, cv=cv, method="predict_proba", n_jobs=4)[:, 1]
    p, r, cortes = precision_recall_curve(y_treino, prob_cv)
    corte = round(float(cortes[(2 * p[:-1] * r[:-1] / np.maximum(p[:-1] + r[:-1], 1e-9)).argmax()]), 2)

    # Avaliação final, com margem de erro por 1.000 reamostragens do teste
    prob, alvo = pipe.predict_proba(X_teste)[:, 1], y_teste.to_numpy()
    rng = np.random.default_rng(SEMENTE)
    aucs = [roc_auc_score(alvo[i], prob[i]) for i in (rng.integers(0, len(alvo), len(alvo)) for _ in range(1000))]

    # Resultado para cada corte possível, de 5% a 95%
    por_corte = []
    for c in np.arange(5, 96) / 100:
        m = prob >= c
        por_corte.append({"corte": float(c), "marcados": int(m.sum()), "acertos": int((m & (alvo == 1)).sum())})

    # Churn real em cada décimo da base, do maior para o menor risco previsto
    ordem = pd.DataFrame({"prob": prob, "real": alvo}).sort_values("prob", ascending=False, ignore_index=True)
    decimos = ordem.groupby(ordem.index * 10 // len(ordem) + 1).agg(previsto=("prob", "mean"), real=("real", "mean"))

    # Peso de cada característica, com faixa de 95% por 200 reamostragens do treino
    colunas = pipe[0].get_feature_names_out()
    escala = pipe[0].named_transformers_["num"]
    media, desvio = float(escala.mean_[0]), float(escala.scale_[0])
    Z, alvo_treino, C = pipe[0].transform(X_treino), y_treino.to_numpy(), pipe[-1].C
    amostras = []
    for _ in range(200):
        i = rng.integers(0, len(Z), len(Z))
        amostras.append(razoes(LogisticRegression(C=C, max_iter=2000).fit(Z[i], alvo_treino[i]).coef_[0], colunas, desvio))
    faixa = pd.concat(amostras, axis=1).quantile([.025, .975], axis=1)
    central = razoes(pipe[-1].coef_[0], colunas, desvio)

    # Regra sem modelo, para comparação: marcar todo contrato mensal
    regra = X_teste["Contract"].eq("Month-to-month").to_numpy()
    topo = np.argsort(-prob, kind="stable")[: regra.sum()]
    return {
        "comparacao": tabela.round(3).reset_index().to_dict("records"),
        "escolhido": "Regressão logística",
        "corte": corte,
        "teste": {"clientes": len(alvo), "cancelaram": int(alvo.sum()), "auc": round(float(roc_auc_score(alvo, prob)), 3),
                  "auc_min": round(float(np.quantile(aucs, .025)), 3), "auc_max": round(float(np.quantile(aucs, .975)), 3),
                  "ap": round(float(average_precision_score(alvo, prob)), 3), "brier": round(float(brier_score_loss(alvo, prob)), 3)},
        "regra_simples": {"marcados": int(regra.sum()), "acertos": int(alvo[regra].sum()), "acertos_modelo": int(alvo[topo].sum())},
        "por_corte": por_corte,
        "decimos": [{"decimo": int(i), "previsto": round(l.previsto * 100, 1), "real": round(l.real * 100, 1)} for i, l in decimos.iterrows()],
        "efeitos": [{"variavel": c, "razao": round(central[c], 2), "minimo": round(faixa.loc[.025, c], 2), "maximo": round(faixa.loc[.975, c], 2)}
                    for c in central.sort_values(ascending=False).index],
        # Tudo que a API precisa para prever, sem carregar o scikit-learn
        "pesos": {"intercepto": float(pipe[-1].intercept_[0]), "coeficientes": dict(zip(colunas, map(float, pipe[-1].coef_[0]))),
                  "medias": dict(zip(colunas, map(float, Z.mean(axis=0)))), "tenure_media": media, "tenure_desvio": desvio},
    }


def principal(origem: str) -> None:
    df = telco.carregar(origem)
    relacoes = telco.relacoes(df, alvo="Churn")
    saida = {
        "qualidade": qualidade(df),
        "relacoes": relacoes.rename(columns={"coluna_a": "variavel"})[["variavel", "publico", "clientes", "medida", "forca"]].to_dict("records"),
        "modelo": treinar(df),
    }
    PASTA.mkdir(exist_ok=True)
    # O ID real não é necessário no painel, então não vai para o servidor
    df.assign(customerID=range(1, len(df) + 1)).to_csv(PASTA / "base.csv", index=False)
    (PASTA / "resultados.json").write_text(json.dumps(saida, ensure_ascii=False, indent=1), encoding="utf-8")
    t = saida["modelo"]["teste"]
    print(f"{len(df):,} clientes | AUC no teste: {t['auc']} | corte: {saida['modelo']['corte']} | arquivos em {PASTA}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    try:
        principal(sys.argv[1])
    except telco.ErroTelco as e:
        raise SystemExit(f"Erro nos dados: {e}")
