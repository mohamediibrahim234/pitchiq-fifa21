"""Loads the trained pipeline + team table and turns stats into a full prediction."""
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from app.schemas import TeamStats


class TeamRatingModel:
    def __init__(self, model_path: Path, metadata_path: Path, teams_path: Path):
        self.pipeline = joblib.load(model_path)
        self.metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        self.features: list[str] = self.metadata["features"]
        self.teams: list[dict] = json.loads(teams_path.read_text(encoding="utf-8"))

        table = pd.DataFrame(self.teams)
        self._overalls = np.sort(table["overall"].to_numpy())
        # standardised matrix for "similar teams" (on the three department ratings + prestige)
        self._sim_cols = ["Attack", "Midfield", "Defence", "IntPrestige"]
        sim = table[self._sim_cols].to_numpy(dtype=float)
        self._sim_mean, self._sim_std = sim.mean(axis=0), sim.std(axis=0) + 1e-9
        self._sim_matrix = (sim - self._sim_mean) / self._sim_std
        self._table = table

    def _frame(self, stats: TeamStats) -> pd.DataFrame:
        return pd.DataFrame([stats.model_dump()])[self.features]

    def _tier(self, value: float) -> str:
        for tier in self.metadata["tiers"]:
            if tier["min"] <= value < tier["max"]:
                return tier["name"]
        return self.metadata["tiers"][-1]["name"]

    def _contributions(self, frame: pd.DataFrame) -> list[dict]:
        """Linear models: coefficient x standardised value = points added vs an average team."""
        steps = getattr(self.pipeline, "named_steps", {})
        scaler, reg = steps.get("standardscaler"), steps.get("ridge")
        if scaler is None or reg is None:
            return []
        z = scaler.transform(frame)[0]
        parts = [{"feature": f, "value": round(float(c * v), 3)} for f, c, v in zip(self.features, reg.coef_, z)]
        return sorted(parts, key=lambda p: abs(p["value"]), reverse=True)

    def predict(self, stats: TeamStats) -> dict:
        frame = self._frame(stats)
        overall = float(np.clip(self.pipeline.predict(frame)[0], 1, 99))

        below = np.searchsorted(self._overalls, overall, side="left")
        percentile = 100.0 * below / len(self._overalls)
        rank = int((self._overalls > overall).sum()) + 1

        point = (frame[self._sim_cols].to_numpy(dtype=float)[0] - self._sim_mean) / self._sim_std
        dist = np.sqrt(((self._sim_matrix - point) ** 2).sum(axis=1))
        # skip exact matches so loading a real team shows *other* clubs like it
        nearest = [i for i in np.argsort(dist) if dist[i] > 1e-6][:5]
        similar = [
            {"name": self._table.at[i, "name"], "league": self._table.at[i, "league"],
             "overall": int(self._table.at[i, "overall"]), "distance": round(float(dist[i]), 3)}
            for i in nearest
        ]

        return {
            "overall": round(overall, 2),
            "overall_rounded": int(round(overall)),
            "tier": self._tier(overall),
            "percentile": round(percentile, 1),
            "rank_estimate": rank,
            "similar_teams": similar,
            "contributions": self._contributions(frame),
        }
