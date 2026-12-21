# Case de churn

- `api/analise.py`: a análise completa, da checagem dos dados ao modelo. Gera os arquivos de `api/dados/`.
- `api/telco.py`: leitura validada, filtros e relações entre colunas.
- `api/main.py`: a API em FastAPI. Documentação em `/api/v1/docs`.
- `web/`: o painel em Next.js com shadcn.
- `vercel.json`: publica os dois juntos em um projeto da Vercel (recurso Services, em beta).

## Rodar no computador

Na pasta `api`, comece pelo script de análise. Ele cria `dados/base.csv`, sem o qual a API não inicia. O CSV é o da
base [Telco Customer Churn](https://www.kaggle.com/datasets/blastchar/telco-customer-churn), do Kaggle:

    uv run --group treino python analise.py CAMINHO_DO_CSV
    uv run --group dev fastapi dev --port 8000
    uv run --group dev pytest -q

Na pasta `web`:

    npm install
    npm run dev

## Publicar

Na pasta deste arquivo:

    npx vercel@latest --prod
