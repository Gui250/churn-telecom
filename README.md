# Quem cancela na operadora

Análise de cancelamento (churn) de 7.043 clientes de telecom: checagem dos dados, relações entre colunas,
modelo de previsão, API em FastAPI e painel em Next.js com shadcn.

**Painel no ar:** https://churn-telecom.vercel.app

Os dados são da base [Telco Customer Churn](https://www.kaggle.com/datasets/blastchar/telco-customer-churn), do Kaggle
(arquivo `WA_Fn-UseC_-Telco-Customer-Churn.csv`).

## O que a análise mostrou

| Grupo | Clientes | Cancelaram |
| --- | ---: | ---: |
| Todos | 7.043 | 26,5% |
| Contrato mensal | 3.875 | 42,7% |
| Contrato mensal, fibra e até 12 meses de casa | 916 | 70,2% |

- Havia 11 cobranças em branco, todas de clientes com zero mês de casa. Foram preenchidas com 0.
- O modelo escolhido foi a regressão logística, com AUC de 0,839 em 1.409 clientes que ele não tinha visto.
- Com corte de risco em 33%, encontrou 267 dos 374 cancelamentos e deu 230 alarmes falsos.
- Marcar todo contrato mensal (773 clientes) encontra 329 cancelamentos. O modelo, com a mesma quantidade, encontra 340.

## Limites

- Os dados mostram associação, não causa: não há motivo de saída registrado.
- Não há datas, então o modelo não foi testado em um período mais recente.
- Não há custo de contato nem de cliente perdido, então o corte de 33% é provisório.

## Onde está cada coisa

- [`output/jupyter-notebook`](output/jupyter-notebook): os notebooks, na ordem `eda-telco-churn`, `relacoes-e-filtros` e
  `modelo-churn`. Na força da relação dos serviços de internet, use os números do segundo: ele mede só quem tem internet.
- [`churn-app/api`](churn-app/api): o script da análise completa e a API.
- [`churn-app/web`](churn-app/web): o painel.

## Como refazer

Os dados não estão neste repositório. Baixe o CSV na página do Kaggle e siga o
[README do aplicativo](churn-app/README.md): o script de análise gera os arquivos que a API usa. O notebook
`eda-telco-churn` lê o CSV original e gera o arquivo tratado que os outros dois usam.
