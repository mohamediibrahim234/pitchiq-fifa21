"""Train the FIFA 21 team "Overall" rating model and export everything the app needs.

    python scripts/train.py

Writes:
  model/fifa_model.joblib   - fitted scikit-learn pipeline
  model/metadata.json       - features, ranges, metrics, model comparison, importances
  model/teams.json          - every team (used for the team picker + "similar teams")
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, cross_validate, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR
from sklearn.tree import DecisionTreeRegressor

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "teams_fifa21.csv"
MODEL_DIR = ROOT / "model"
SEED = 42

FEATURES = [
    "Attack", "Midfield", "Defence", "TransferBudget",
    "DomesticPrestige", "IntPrestige", "Players", "AllTeamAverageAge",
]
TARGET = "Overall"
TIERS = [  # same tiers as the EDA donut chart
    {"name": "Bronze", "min": 0, "max": 65},
    {"name": "Silver", "min": 65, "max": 75},
    {"name": "Gold", "min": 75, "max": 85},
    {"name": "Elite", "min": 85, "max": 100},
]


def load_data(path: Path = DATA) -> pd.DataFrame:
    df = pd.read_csv(path, encoding="utf-8")
    df = df.drop_duplicates(subset="ID").reset_index(drop=True)
    df["Name"] = df["Name"].str.strip()
    df["League"] = df["League"].str.replace(r"\s*\(\d+\)$", "", regex=True).str.strip()
    return df


def candidates() -> dict:
    return {
        "Ridge": make_pipeline(StandardScaler(), Ridge(alpha=1.0)),
        "SVR (RBF)": make_pipeline(StandardScaler(), SVR(kernel="rbf", C=100, gamma=0.1, epsilon=0.1)),
        "Decision Tree": DecisionTreeRegressor(max_depth=5, random_state=SEED),
        "Random Forest": RandomForestRegressor(n_estimators=300, max_depth=10, random_state=SEED, n_jobs=-1),
        "Gradient Boosting": GradientBoostingRegressor(n_estimators=300, learning_rate=0.05, max_depth=3,
                                                       random_state=SEED),
    }


def main() -> None:
    df = load_data()
    X, y = df[FEATURES], df[TARGET]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=SEED)

    cv = KFold(n_splits=5, shuffle=True, random_state=SEED)
    comparison = []
    for name, est in candidates().items():
        scores = cross_validate(est, X_train, y_train, cv=cv,
                                scoring=("r2", "neg_mean_absolute_error"), n_jobs=1)
        comparison.append({
            "model": name,
            "cv_r2": round(float(scores["test_r2"].mean()), 4),
            "cv_mae": round(float(-scores["test_neg_mean_absolute_error"].mean()), 4),
        })
        print(f"{name:<18} CV R2={comparison[-1]['cv_r2']:.4f}  MAE={comparison[-1]['cv_mae']:.3f}")

    best_name = max(comparison, key=lambda r: r["cv_r2"])["model"]
    model = candidates()[best_name].fit(X_train, y_train)
    pred = model.predict(X_test)
    test = {
        "r2": round(float(r2_score(y_test, pred)), 4),
        "mae": round(float(mean_absolute_error(y_test, pred)), 4),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, pred))), 4),
    }
    print(f"\nBest: {best_name}  test R2={test['r2']}  MAE={test['mae']}  RMSE={test['rmse']}")

    imp = permutation_importance(model, X_test, y_test, n_repeats=20, random_state=SEED)
    importances = sorted(
        ({"feature": f, "importance": round(float(v), 4)} for f, v in zip(FEATURES, imp.importances_mean)),
        key=lambda r: r["importance"], reverse=True,
    )

    # Final model: refit on all rows so the app uses every team.
    final = candidates()[best_name].fit(X, y)

    MODEL_DIR.mkdir(exist_ok=True)
    joblib.dump(final, MODEL_DIR / "fifa_model.joblib", compress=3)

    ranges = {f: {"min": float(X[f].min()), "max": float(X[f].max()), "median": float(X[f].median())}
              for f in FEATURES}
    league_avg = (df.groupby("League")[["Overall", "Attack", "Midfield", "Defence"]].mean()
                  .round(2).sort_values("Overall", ascending=False))
    metadata = {
        "project": "PitchIQ - FIFA 21 Team Rating Predictor",
        "model": best_name,
        "target": TARGET,
        "features": FEATURES,
        "ranges": ranges,
        "tiers": TIERS,
        "test_metrics": test,
        "model_comparison": comparison,
        "feature_importance": importances,
        "n_teams": int(len(df)),
        "n_leagues": int(df["League"].nunique()),
        "top_leagues": [{"league": k, **v} for k, v in league_avg.head(10).to_dict(orient="index").items()],
        "sklearn_version": sklearn.__version__,
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    (MODEL_DIR / "metadata.json").write_text(json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8")

    teams = df[["ID", "Name", "League", TARGET] + FEATURES].sort_values(TARGET, ascending=False)
    teams = teams.rename(columns={"ID": "id", "Name": "name", "League": "league", TARGET: "overall"})
    (MODEL_DIR / "teams.json").write_text(
        json.dumps(teams.to_dict(orient="records"), ensure_ascii=False), encoding="utf-8")
    print(f"Saved model + metadata + {len(teams)} teams to {MODEL_DIR}")


if __name__ == "__main__":
    main()
