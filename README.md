# ⚽ PitchIQ — FIFA 21 Team Rating Predictor

Predict a club's **FIFA 21 Overall rating** from its squad stats, see where it would rank among all 731
clubs and national teams, and find the real teams that play most like it — all over a live **three.js 3D stadium**.

![PitchIQ hero](docs/images/hero.png)

| Squad builder + FUT-style result card | Model leaderboard & league insights |
|---|---|
| ![predictor](docs/images/predictor.png) | ![insights](docs/images/insights.png) |

## Highlights

- **Model:** scaled Ridge regression, picked from 5 candidates with 5-fold cross-validation
  — **test R² 0.986, MAE ±0.51 rating points**.
- **Explainable:** every prediction shows how many rating points each stat adds vs. an average team.
- **Similar teams:** nearest real teams by attack / midfield / defence / prestige.
- **3D background:** night stadium with floodlights, a waving crowd and a match ball — the crowd jumps when your team changes tier.
- **Production-ready API:** FastAPI + Pydantic validation, `/health`, OpenAPI docs at `/docs`, Docker image, tests.

## Project structure

```
PitchIQ-FIFA21/
├── app/                 FastAPI service (main.py, model.py, schemas.py, config.py, launcher.py)
├── static/              web UI: index.html, style.css, app.js, scene.js (three.js stadium), vendor/three.js
├── model/               fifa_model.joblib, metadata.json, teams.json  (created by scripts/train.py)
├── data/                teams_fifa21.csv
├── notebooks/           fifa21_team_analysis.ipynb  (EDA + model comparison, fully executed)
├── scripts/             train.py (retrain + export), capture_screenshots.py
├── tests/               API tests (pytest)
├── Dockerfile           ready for Hugging Face Spaces / Render / Railway / any Docker host
└── run.bat              one-click local run on Windows
```

## Run it

**Windows (one click):** double-click `run.bat` — it creates `.venv`, installs requirements, starts the server and opens the browser.

**Any OS:**
```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open http://127.0.0.1:8000 (UI) or http://127.0.0.1:8000/docs (API).

**Docker:**
```bash
docker build -t pitchiq .
docker run -p 7860:7860 pitchiq
```

### Deploy live (Render, free)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mohamediibrahim234/pitchiq-fifa21)

`render.yaml` runs the real FastAPI server from the Dockerfile on Render's free plan (health check on `/health`,
auto-deploy on every push). Free instances sleep after ~15 min without traffic; the first request then takes ~1 min.

The same image also runs on Hugging Face Docker Spaces (`python scripts/deploy_hf_space.py`, needs HF PRO),
Railway, Koyeb or any Docker host — it listens on `$PORT` (default 7860) as a non-root user.

## API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | status + model name + test R² |
| GET | `/api/meta` | features, ranges, metrics, model comparison, top leagues |
| GET | `/api/teams` | all 731 teams with their real stats |
| POST | `/api/predict` | squad stats → overall, tier, rank, percentile, similar teams, contributions |

```bash
curl -X POST http://127.0.0.1:8000/api/predict -H "Content-Type: application/json" -d '{
  "Attack": 86, "Midfield": 83, "Defence": 80, "TransferBudget": 90000000,
  "DomesticPrestige": 9, "IntPrestige": 9, "Players": 33, "AllTeamAverageAge": 24.5 }'
```

## Model

| Model | CV R² | CV MAE |
|---|---|---|
| **Ridge (scaled)** | **0.983** | **0.51** |
| Gradient Boosting | 0.978 | 0.56 |
| Random Forest | 0.975 | 0.61 |
| SVR (RBF, scaled) | 0.959 | 0.70 |
| Decision Tree | 0.950 | 0.86 |

Overall is almost a linear blend of the three department ratings, so a regularised linear model beats the tree ensembles
while staying fully explainable. See [`notebooks/fifa21_team_analysis.ipynb`](notebooks/fifa21_team_analysis.ipynb) for the full analysis.

**Retrain:** `pip install -r requirements-dev.txt && python scripts/train.py`
**Tests:** `pytest`

## What was fixed vs. the first notebook
- Hard-coded `E:/data/...` path → relative `data/` path; model was saved to the home folder → saved in `model/`.
- League names cleaned (`"English Premier League (1)"` → `"English Premier League"`).
- Scaling moved inside pipelines; models compared with 5-fold CV instead of one split.
- Removed the heavy `lazypredict` dependency; the final model is chosen by CV, not by a single leaderboard.
- Final model + metadata exported for the web app instead of an unused LightGBM pickle.

---
Built with scikit-learn, FastAPI and three.js. Data: FIFA 21 team ratings.
