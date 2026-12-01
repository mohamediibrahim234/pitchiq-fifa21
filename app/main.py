"""FastAPI app: 3D web UI at /, JSON API under /api, docs at /docs."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app import config
from app.schemas import HealthResponse, PredictionResponse, TeamStats

logging.basicConfig(level=config.LOG_LEVEL, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("pitchiq")


@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("Loading model...")
    from app.model import TeamRatingModel  # heavy import (sklearn) happens here, once

    app.state.model = TeamRatingModel(config.MODEL_PATH, config.METADATA_PATH, config.TEAMS_PATH)
    log.info("Model ready (%s, %d teams).", app.state.model.metadata["model"], len(app.state.model.teams))
    yield
    app.state.model = None


app = FastAPI(
    title="PitchIQ - FIFA 21 Team Rating API",
    description="Predicts a club's FIFA 21 Overall rating from its squad stats, and finds the most "
                "similar real teams. Trained on 731 FIFA 21 teams.",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS,
                   allow_methods=["GET", "POST"], allow_headers=["*"])


def _model(request: Request):
    model = getattr(request.app.state, "model", None)
    if model is None:
        raise HTTPException(status_code=503, detail="Model is not loaded yet")
    return model


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(config.STATIC_DIR / "index.html")


@app.get("/health", response_model=HealthResponse)
def health(request: Request):
    model = getattr(request.app.state, "model", None)
    return HealthResponse(
        app=config.APP_NAME,
        status="ok" if model else "loading",
        model_loaded=model is not None,
        model=model.metadata.get("model") if model else None,
        test_r2=model.metadata["test_metrics"]["r2"] if model else None,
    )


@app.get("/api/meta")
def meta(request: Request):
    """Model info, feature ranges, metrics, model comparison and top leagues."""
    return _model(request).metadata


@app.get("/api/teams")
def teams(request: Request):
    """All 731 teams with their real stats (sorted by Overall)."""
    return _model(request).teams


@app.post("/api/predict", response_model=PredictionResponse)
async def predict(stats: TeamStats, request: Request):
    model = _model(request)
    try:
        return await run_in_threadpool(model.predict, stats)
    except Exception as exc:
        log.exception("Prediction failed")
        raise HTTPException(status_code=500, detail="Prediction failed") from exc


app.mount("/static", StaticFiles(directory=config.STATIC_DIR), name="static")
