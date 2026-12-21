"""Testes da API. Uso: uv run --group dev pytest -q"""
import pytest
from fastapi.testclient import TestClient

from main import app

api = TestClient(app)
PERFIL = {"tenure": 1, "contrato": "Month-to-month", "internet": "Fiber optic", "pagamento": "Electronic check"}


def segmento(**filtros):
    r = api.get("/api/v1/segmento", params=filtros)
    assert r.status_code == 200, r.text
    return r.json()


def test_base_inteira():
    s = segmento()
    assert (s["clientes"], s["cancelados"], s["churn_pct"], s["base_pct"]) == (7043, 1869, 26.5, 100)
    # Cada recorte precisa somar a base inteira
    assert all(sum(g["clientes"] for g in grupos) == 7043 for grupos in s["grupos"].values())


def test_segmento_filtrado():
    s = segmento(contrato="Month-to-month", internet="Fiber optic")
    assert (s["clientes"], s["cancelados"], s["churn_pct"]) == (2128, 1162, 54.6)


def test_primeiro_ano():
    s = segmento(contrato="Month-to-month", internet="Fiber optic", faixa="0-12")
    assert (s["clientes"], s["cancelados"], s["churn_pct"]) == (916, 643, 70.2)
    assert [g["categoria"] for g in s["grupos"]["faixa"]] == ["0-6", "7-12"]


@pytest.mark.parametrize("filtro", [{"contrato": "Mensal"}, {"internet": "5G"}, {"faixa": "0-99"}])
def test_filtro_invalido(filtro):
    assert api.get("/api/v1/segmento", params=filtro).status_code == 422


def test_resultados_do_modelo():
    m = api.get("/api/v1/modelo").json()
    assert (m["teste"]["auc"], m["corte"]) == (0.839, 0.33)
    no_corte = next(l for l in m["por_corte"] if l["corte"] == m["corte"])
    assert (no_corte["marcados"], no_corte["acertos"]) == (497, 267)
    assert "pesos" not in m


def test_nenhuma_rota_expoe_clientes():
    for rota in ("qualidade", "relacoes", "segmento", "modelo"):
        assert "customerID" not in api.get(f"/api/v1/{rota}").text


def test_previsao():
    alto = api.post("/api/v1/prever", json=PERFIL).json()
    baixo = api.post("/api/v1/prever", json=PERFIL | {"tenure": 60, "contrato": "Two year"}).json()
    assert alto["em_risco"] and not baixo["em_risco"]
    assert 0 < baixo["probabilidade"] < alto["probabilidade"] < 1


@pytest.mark.parametrize("mudanca", [
    {"tenure": -1}, {"tenure": 73}, {"tenure": "x"}, {"contrato": "Mensal"},
    {"internet": "No", "suporte": True},           # adicional sem internet
    {"telefone": False, "varias_linhas": True},    # várias linhas sem telefone
])
def test_previsao_invalida(mudanca):
    assert api.post("/api/v1/prever", json=PERFIL | mudanca).status_code == 422
