# VolatusTennis

[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue.svg)](https://www.python.org/downloads/)
[![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub%20Pages-222222.svg)](https://volatustennis.me)
[![Daily Tennis Predictions](https://github.com/migueloliveira6/VolatusTennis/actions/workflows/predictions.yml/badge.svg)](https://github.com/migueloliveira6/VolatusTennis/actions/workflows/predictions.yml)

Previsões diárias de jogos de ténis ATP com machine learning: probabilidades calibradas, ELO por superfície, valor das odds e histórico público de acertos.

🌐 **Site:** [volatustennis.me](https://volatustennis.me)

## Índice

- [Sobre o projeto](#sobre-o-projeto)
- [O site](#o-site)
- [Arquitetura](#arquitetura)
- [Instalação](#instalação)
- [Uso](#uso)
- [Modelo de machine learning](#modelo-de-machine-learning)
- [Pipeline diária (CI/CD)](#pipeline-diária-cicd)
- [Formatos de dados](#formatos-de-dados)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Clustering de estilos de jogo](#clustering-de-estilos-de-jogo)
- [Contribuir](#contribuir)
- [Agradecimentos e contacto](#agradecimentos-e-contacto)

## Sobre o projeto

O **VolatusTennis** prevê o vencedor dos jogos ATP do dia seguinte e publica as previsões num site estático. Combina:

- **Modelo XGBoost** treinado com jogos ATP, Challenger e qualifying desde 2000, com ELO por superfície calculado dentro do modelo, ranking, forma recente, confrontos diretos e estatísticas de serviço/resposta.
- **Probabilidades calibradas** e **apostas com Kelly fracionado**: o site mostra a probabilidade de cada jogador, se as odds têm valor e o stake sugerido em % da banca.
- **Pipeline automática** em GitHub Actions: compara as previsões de ontem com os resultados reais, faz scraping dos jogos de amanhã, gera previsões e publica no GitHub Pages.
- **Histórico público**: cada previsão avaliada fica registada com o resultado, as odds e o lucro da aposta sugerida.
- **Notificações no Telegram** com as previsões e o resumo do dia anterior.

> As previsões são informação estatística e não aconselhamento de apostas.

## O site

| Separador | Conteúdo |
|---|---|
| **Previsões** | Jogos de amanhã por torneio: vencedor previsto, probabilidade, diferença de ELO, H2H, odds, stake sugerido e ROI esperado. Filtros por torneio e "Só com valor". |
| **Estatísticas** | Taxa de acerto global, evolução mensal, acerto por faixa de confiança, Top 10 por superfície e evolução do ELO. |
| **Histórico** | Cada previsão avaliada, jogo a jogo, com filtros (período, torneio, superfície, confiança, jogador, só apostas), ROI e lucro das apostas sugeridas, curva da banca, maior queda e gráfico de calibração (confiança vs. acerto real). |
| **Estilos** | Estilos de jogo dos jogadores por temporada: mapa, distribuição pelos grupos, evolução e perfil de cada grupo, com pesquisa por jogador. |

O site é feito em [React](https://react.dev/) e TypeScript, com [Chart.js](https://www.chartjs.org/), e compilado pelo [Vite](https://vite.dev/) para ficheiros estáticos. O código está em [`frontend/`](frontend/README.md). Funciona em telemóvel e com teclado e leitores de ecrã (separadores e pesquisa com WAI-ARIA).

### Instalar no telemóvel

O site instala-se como uma app (PWA), com ícone no ecrã principal, ecrã inteiro e funcionamento offline com os últimos dados guardados:

- **Android:** abrir o site no Chrome e tocar em **Instalar** no site, ou em **Instalar app** no menu do Chrome.
- **iPhone:** abrir o site no Safari, tocar em **Partilhar** e escolher **Adicionar ao ecrã principal**. O botão **Instalar** do site mostra estes passos.

Os avisos diários das previsões chegam pelo canal do Telegram (botão **Telegram** no site).

## Arquitetura

```
 ┌────────────── Dados e treino (GitHub Actions) ────────────┐
 │  cron-job.org ── repository_dispatch (~21:00 UTC)         │
 │        ▼                                                  │
 │  TennisMyLife (CSV ATP, Challenger e qualifying)          │
 │        ▼                                                  │
 │  check_finished_games.py  ── o TML mudou? se não, sai     │
 │        ▼                                                  │
 │  BD tennis_tml.db (ELO recalculado) ──► release dados-tml │
 │        │  ≥ 50 jogos de treino novos                      │
 │        ▼                                                  │
 │  train_model.py ──► release modelo-producao               │
 │                     (usado pelos dois workflows abaixo)   │
 └───────────────────────────────────────────────────────────┘

 ┌────────────── Pipeline diária (GitHub Actions) ───────────┐
 │  cron-job.org ── repository_dispatch (~22:05 UTC)         │
 │        ▼                                                  │
 │  restaura estado do gh-pages (analytics + histórico)      │
 │        ▼                                                  │
 │  compare_predictions_results.py  (previsões de ontem      │
 │        │                          vs. resultados reais)   │
 │        ▼                                                  │
 │  engine.py  (BetExplorer: jogos + odds de amanhã          │
 │        │     → previsões → Telegram)                      │
 │        ▼                                                  │
 │  generate_predictions.py · generate_analytics.py          │
 │        ▼                                                  │
 │  snapshot predicts/history/predictions_<data>.json        │
 │        ▼                                                  │
 │  deploy de docs/ para o gh-pages ──► volatustennis.me     │
 └───────────────────────────────────────────────────────────┘

 ┌────────────── Jogos novos (GitHub Actions) ───────────────┐
 │  cron-job.org ── repository_dispatch (~04:50 UTC)         │
 │        ▼                                                  │
 │  check_new_matches.py  (jogos com odds que ainda não      │
 │        │                estão em predictions.json)        │
 │        ▼                                                  │
 │  previsões ──► predictions.json + snapshot do dia         │
 │        │       + Telegram só com os jogos novos           │
 │        ▼                                                  │
 │  commit de predicts/ no gh-pages                          │
 └───────────────────────────────────────────────────────────┘
```

A base de dados SQLite e o modelo em produção **não estão no git**: vivem em duas releases do GitHub, substituídas a cada atualização (`dados-tml` e `modelo-producao`). Os workflows descarregam o modelo da release; o `models/*.pkl` do repositório só é usado se a release não existir.

## Instalação

### Pré-requisitos

- Python 3.10 ou superior (o CI usa 3.10)
- Git

### Passos

```bash
git clone https://github.com/migueloliveira6/VolatusTennis.git
cd VolatusTennis
python -m venv .venv
```

Ativar o ambiente virtual:

```bash
# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# Linux/macOS
source .venv/bin/activate
```

```bash
pip install -r requirements.txt
```

### Variáveis de ambiente

Crie um ficheiro `.env` na raiz (não vai para o git):

| Variável | Para quê | Default |
|---|---|---|
| `DB_PATH` | BD SQLite com os jogos | `datasets/tennis_data.db` (use `datasets/tennis_tml.db`) |
| `MODEL_PATH` | Pasta dos modelos | `models` |
| `PREVISOES_PATH` | Pasta dos CSV de previsões e comparações | `previsoes` |
| `NAME_LOOKUP` | Mapeamento de nomes BetExplorer → Sackmann | `notebooks/name_lookup.csv` |
| `TOKEN_BOT`, `CHAT_ID` | Bot do Telegram (opcional) | — |
| `PREDICTIONS_JSON_URL` | `predictions.json` publicado (fallback do compare) | — |
| `KELLY_FRACTION`, `MIN_EDGE`, `MAX_STAKE` | Gestão de banca | `0.25`, `0.02`, `0.05` |
| `OPTUNA_TRIALS` | Nº de tentativas de afinação no treino | `10` |

Exemplo:

```env
DB_PATH=datasets/tennis_data_2026_v4.db
MODEL_PATH=models
PREVISOES_PATH=previsoes
TOKEN_BOT=o_token_do_bot
CHAT_ID=o_chat_id
```

## Uso

> ⚠️ O `src/engine.py` faz scraping e **envia mensagens para o Telegram**. Não o use para testar alterações; para isso use os testes ou `predict_match` diretamente.

### Atualizar a base de dados com jogos novos

Os jogos vêm do [TennisMyLife](https://stats.tennismylife.org/), que publica todos os dias CSVs no formato do Sackmann: ATP, Challengers e qualifying, incluindo os torneios da semana em curso. Um só comando descarrega os ficheiros que mudaram (cache em `datasets/tml/`), reconstrói a BD de 2012 até hoje e calcula o ELO:

```bash
python src/build_tml_db.py --dry-run
```

```bash
python src/build_tml_db.py
```

Para o dia a dia há um verificador que só faz trabalho quando o TennisMyLife tem jogos novos. Corre sozinho no GitHub Actions (ver [Pipeline diária](#pipeline-diária-cicd)), mas também pode ser corrido localmente:

```bash
python src/check_finished_games.py --dry-run
```

```bash
python src/check_finished_games.py
```

Compara a data de cada ficheiro no TennisMyLife com a versão usada na BD. Sem alterações, termina num segundo. Com alterações, junta os jogos novos à BD (mostra-os por torneio) e, se desde o último treino entraram pelo menos 50 jogos de treino (`--min-novos`), treina o modelo para `models/tml/`. `--sem-treino` só atualiza a BD.

O resultado é `datasets/tennis_tml.db` (cerca de 65 MB, em segundos). A BD é escrita num ficheiro temporário e só substitui a anterior no fim, por isso pode ser corrida sempre que quiser. `--offline` usa só a cache. Os jogadores são identificados pelo ID da ATP; o nome é o mais recente que o TML usa. Os nomes que chegam do BetExplorer são ligados aos da BD por `src/player_names.py` (ignora acentos, hífens, apóstrofos e a ordem dos nomes).

Para trabalhar com a BD da produção sem a reconstruir:

```bash
gh release download dados-tml --dir datasets --clobber
```

O caminho antigo (Sackmann + TennisAbstract + `update_from_csv.py` / `daily_update.py`) já não é usado e fica só como referência.

### Treinar o modelo

```bash
python src/train_model.py
```

Carrega os jogos desde 2012: 2012 e 2013 só aquecem o estado (ELO, forma, H2H) e o treino usa os jogos de 2014 até ao presente (`--start-year`, `--history-start-year`). No fim:
- substitui o modelo em `models/`;
- regista as métricas em `models/manifest.json` e `metrics/metrics_history.csv`.

Em produção não é preciso fazer isto à mão: o workflow `update_tml.yml` treina e publica o modelo na release `modelo-producao`.

Opções úteis:

```bash
# treino rápido de teste, sem tocar em models/
python src/train_model.py --start-year 2022 --trials 5 --model-dir /tmp/modelo_teste

# ver o resumo do modelo de produção
python src/model_elo_xgboost.py
```

### Comparar previsões com resultados

```bash
python src/compare_predictions_results.py --pred-json-file predictions_2026-11-05.json --results-date 2026-11-05
```

O script gera `previsoes/comparacao_previsoes_<data>.csv` com o acerto, as odds, o stake e o lucro de cada previsão. Depois, `python src/generate_analytics.py` atualiza os JSON do site (estatísticas e histórico).

### Testes

```bash
pytest -q
```

### Ver o site localmente

Com o [Node.js](https://nodejs.org/) 22 ou mais recente:

```bash
cd frontend
npm ci
npm run dev
```

Abra o endereço que aparece no terminal. Os dados são os publicados em volatustennis.me. Os outros comandos e a forma de repor uma versão anterior estão em [`frontend/README.md`](frontend/README.md).

## Modelo de machine learning

### ELO por superfície

O ELO é calculado dentro do modelo, numa passagem cronológica pelos jogos (data → torneio → ronda), com uma classificação global e uma por superfície:

```
ELO_novo = ELO_antigo + K × (resultado − probabilidade_esperada)
K = 250 / (n + 5)^0.4 × multiplicador
```

- `n` é o nº de jogos que o jogador já disputou. Jogadores novos sobem e descem depressa; veteranos estabilizam.
- O multiplicador vale 1.1 em Grand Slams e 0.85 em Challengers e qualifying.
- Não há decaimento por ano civil.

### Jogos especiais

| Tipo | ELO | Exemplo de treino |
|---|---|---|
| Walkover (W/O) | não conta | não |
| Abandono (RET), desclassificação, jogo interrompido | K × 0.5 | não |
| Laver Cup (exibição) | não conta | não |
| Davis Cup, Jogos Olímpicos, United/ATP Cup, qualifying | normal | sim |

### Features

Todas as features usam apenas jogos anteriores ao jogo a prever:

| Grupo | Features |
|---|---|
| ELO | ELO global e por superfície, combinação dos dois, probabilidade ELO, nº de jogos |
| Ranking | ranking (log), pontos, idade |
| Forma | vitórias nos últimos 5/10/25/50 jogos, taxa de vitória na superfície |
| H2H | taxa de vitória e nº de confrontos diretos |
| Serviço/resposta | médias móveis exponenciais de pontos ganhos no serviço e na resposta (ajustadas à qualidade do adversário), aces e duplas faltas |
| Contexto | superfície, nível do torneio, melhor de 3/5 sets, qualifying |

Existem também features de **momentum** (variação do ELO em 30/90 dias) e **fadiga** (dias de descanso, jogos e minutos recentes). Estão ligadas por defeito, porque a BD passou a ser atualizada todos os dias. Nos jogos de 2026 a fadiga melhora um pouco as previsões, mesmo com o estado dos jogadores atrasado alguns dias; o momentum quase não faz diferença. Desligam-se com `--exclude-groups fatigue momentum`.

### Treino, avaliação e calibração

- XGBoost com afinação de hiperparâmetros (Optuna + validação cruzada temporal).
- Avaliação nos 15% de jogos mais recentes, nunca vistos no treino. Depois, novo treino com 100% dos dados.
- **Previsão simétrica:** média de P(A vence B) e 1 − P(B vence A).
- **Calibração** das probabilidades (Platt ou isotónica), escolhida num bloco temporal próprio.

Resultados no holdout (cerca de 18 mil jogos completos, mai/2025 – dez/2026, dados do TennisMyLife):

| | Log loss | Brier | Accuracy | AUC |
|---|---|---|---|---|
| **VolatusTennis** | **0.613** | **0.213** | **66.2%** | **0.722** |
| Só ELO | 0.635 | 0.222 | 64.0% | 0.694 |
| Pontos de ranking | 0.660 | 0.230 | 62.6% | 0.675 |
| Mais bem classificado ganha | — | — | 62.7% | — |

Só jogos ATP: log loss 0.596, accuracy 67.5%.

### Valor das apostas

O "Stake sugerido" é calculado com **¼ do critério de Kelly**:
- só há aposta quando a probabilidade do modelo supera a implícita na odd em pelo menos 2 pontos percentuais;
- o stake nunca passa de 5% da banca.

Estes valores são configuráveis no `.env`.

## Pipeline diária (CI/CD)

Antes das previsões (~21:00 UTC) corre `.github/workflows/update_tml.yml`, disparado pelo cron-job.org com o `event_type` `update-tml-db` (também pode ser corrido à mão em *Actions*, com a opção de forçar o treino):

1. Descarrega a BD da release `dados-tml` e o modelo da release `modelo-producao` (os CSV do TennisMyLife ficam em cache do Actions).
2. Corre `check_finished_games.py`: se o TennisMyLife mudou, junta os jogos novos à BD e publica-a de novo na release.
3. Se entraram pelo menos 50 jogos de treino novos desde o último treino, treina o modelo e substitui-o na release `modelo-producao`, que passa logo a ser o modelo do site e do Telegram.

O workflow `.github/workflows/predictions.yml` corre todos os dias. É disparado pelo [cron-job.org](https://cron-job.org) através de um `repository_dispatch` (`run-daily-predictions`).

1. Restaura do branch `gh-pages` o estado acumulado: `docs/analytics/*.json` (estatísticas e histórico) e os snapshots `docs/predicts/history/`.
2. **Compara** as previsões de ontem (snapshot do dia) com os resultados reais.
3. Descarrega o modelo da release `modelo-producao`, **faz scraping** dos jogos e odds de amanhã no BetExplorer, **gera as previsões** e **envia-as para o Telegram**. Se o BetExplorer recusar os pedidos (erro 429), espera e tenta de novo; se continuar sem responder, o Telegram e o site dizem que não foi possível obter os jogos, em vez de dizerem que não há.
4. Gera `docs/predicts/predictions.json` e atualiza as estatísticas e o `track_record.json`.
5. Guarda o snapshot do dia e atualiza o Top 10 e a evolução do ELO.
6. Compila o site (`frontend/`) e publica tudo no `gh-pages`, que serve [volatustennis.me](https://volatustennis.me). Se a compilação falhar, as previsões são publicadas na mesma e o site fica na versão anterior.

Cerca de 6h depois (~04:50 UTC) corre um segundo workflow, `.github/workflows/check_new_matches.yml`, disparado pelo cron-job.org com o `event_type` `check-new-matches`. Alguns jogos do dia só aparecem no BetExplorer depois do run principal (a ronda anterior acaba tarde). Este workflow procura jogos com odds, ainda por começar, que não estejam no site, prevê só esses e acrescenta-os às previsões e ao snapshot do dia. Envia ainda uma mensagem no Telegram só com os jogos novos. Para testar localmente sem escrever nem enviar nada:

```bash
python src/check_new_matches.py --site-dir <pasta com o gh-pages> --dry-run
```

O estado do site vive no `gh-pages`. Os JSON de `docs/analytics` e `docs/predicts` no `main` não são a fonte de verdade.

## Formatos de dados

### `docs/predicts/predictions.json`

```json
[
  {
    "Torneio": "Paris",
    "Jogador 1": "Jannik Sinner",
    "Jogador 2": "Ben Shelton",
    "Vencedor Previsto": "Jannik Sinner",
    "Confiança (%)": 74.2,
    "ELO Diff": 210.5,
    "H2H": "5-1 (83% para Jannik Sinner)",
    "Odd 1": 1.35,
    "Odd 2": 3.2,
    "Superfície": "Hard",
    "Valor Aposta": 0.012,
    "ROI Esperado (%)": 0.2
  }
]
```

`Valor Aposta` é o stake sugerido como fração da banca (0.012 = 1,2%). O CSV equivalente fica em `previsoes/previsoes_tenis_<data>.csv`.

### `docs/analytics/track_record.json`

Uma linha por previsão avaliada (alimenta o separador Histórico):

```json
{"date": "2026-11-05", "tourney": "Paris", "surface": "Hard", "p1": "Jannik Sinner", "p2": "Ben Shelton",
 "pick": "Jannik Sinner", "winner": "Jannik Sinner", "score": "6-4 7-6(3)", "conf": 74.2,
 "correct": true, "odd": 1.35, "stake": 0.012, "profit": 0.0042}
```

## Estrutura do projeto

```
VolatusTennis/
├── .github/workflows/
│   └── predictions.yml         # pipeline diária
├── frontend/                   # site em React (compilado para docs/ ao publicar)
├── docs/                       # dados do site (GitHub Pages)
│   ├── predicts/               # previsões do dia + snapshots
│   ├── analytics/              # estatísticas, histórico, clustering
│   └── data/                   # top 10 e evolução do ELO
├── models/                     # modelo de produção (+ manifest.json)
├── src/
│   ├── engine.py               # produção: scraping → previsões → Telegram
│   ├── model_elo_xgboost.py    # TennisPredictor (treino e previsão)
│   ├── features.py             # estado dos jogadores e features
│   ├── evaluation.py           # métricas, baselines, calibração
│   ├── train_model.py          # ponto único de treino
│   ├── elo_calculator.py       # ELO com K dinâmico
│   ├── match_policy.py         # walkovers, abandonos, exibições, ordem das rondas
│   ├── db.py                   # acesso à BD SQLite
│   ├── build_tml_db.py         # construir/atualizar a BD a partir do TennisMyLife
│   ├── tml_data.py             # descarregar e converter os CSV do TennisMyLife
│   ├── check_finished_games.py # jogos novos do TennisMyLife → BD → treino
│   ├── player_names.py         # ligar nomes do BetExplorer aos da BD
│   ├── update_from_csv.py      # caminho antigo (Sackmann), já não usado
│   ├── recompute_elo.py        # recalcular o ELO numa cópia da BD
│   ├── compare_predictions_results.py
│   ├── generate_predictions.py
│   ├── generate_analytics.py
│   └── track_record.py         # histórico jogo a jogo
├── clustering/style_clustering/ # clustering de estilos de jogo
├── notebooks/                  # só o name_lookup.csv (correções de nomes)
├── tests/                      # pytest
├── main.py                     # CLI do clustering
├── streamlit_app.py            # explorador do clustering
└── requirements.txt
```

## Clustering de estilos de jogo

Pipeline separada que agrupa jogadores ATP por temporada segundo o estilo de jogo (serviço, resposta, superfície, agressividade). Compara KMeans, GMM, clustering hierárquico e HDBSCAN.

```bash
python main.py --db-path datasets/tennis_data.db --start-year 2024 --end-year 2024
```

```bash
python scripts/export_clustering_json.py   # gera os JSON do separador Clustering
```

```bash
streamlit run streamlit_app.py             # explorador interativo
```

As saídas ficam em `outputs/`: `player_season_clusters.csv`, `cluster_profiles.csv`, `clustering_metrics.csv`, `cluster_report.json` e `figures/`.

## Contribuir

1. Faça fork do projeto e crie um branch (`git checkout -b feature/nova-funcionalidade`).
2. Corra os testes (`pytest -q`) antes de submeter.
3. Abra um Pull Request a descrever a alteração.

O código, os comentários e as colunas de dados estão em português; mantenha essa convenção.

## Agradecimentos e contacto

- [TennisMyLife](https://stats.tennismylife.org/): jogos ATP, Challenger e qualifying. Os dados são para uso pessoal, educativo e **não comercial**; o VolatusTennis não tem fins comerciais
- [Jeff Sackmann / tennis_atp](https://github.com/JeffSackmann/tennis_atp) e [Tennis Abstract](https://www.tennisabstract.com/): formato dos dados e histórico usado nas versões anteriores
- [BetExplorer](https://www.betexplorer.com/tennis/): jogos, odds e resultados do dia (até 11/2026 o TennisExplorer, que fecha a 16/12/2026)
- [XGBoost](https://xgboost.readthedocs.io/), [Optuna](https://optuna.org/), [scikit-learn](https://scikit-learn.org/), [React](https://react.dev/), [Vite](https://vite.dev/), [Chart.js](https://www.chartjs.org/)

**LinkedIn:** [luis-oliveira6](https://www.linkedin.com/in/luis-oliveira6) · **Site:** [volatustennis.me](https://volatustennis.me) · **Repositório:** [github.com/migueloliveira6/VolatusTennis](https://github.com/migueloliveira6/VolatusTennis)

⭐ Se este projeto te foi útil, considera dar uma estrela!
