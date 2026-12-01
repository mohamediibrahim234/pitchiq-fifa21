import pytest
from fastapi.testclient import TestClient

from app.main import app

LIVERPOOL_LIKE = {
    "Attack": 86, "Midfield": 83, "Defence": 80, "TransferBudget": 90_000_000,
    "DomesticPrestige": 9, "IntPrestige": 9, "Players": 33, "AllTeamAverageAge": 24.5,
}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    body = client.get("/health").json()
    assert body["app"] == "PitchIQ"
    assert body["model_loaded"] is True
    assert body["test_r2"] > 0.95


def test_index_served(client):
    r = client.get("/")
    assert r.status_code == 200
    assert "PitchIQ" in r.text


def test_meta_and_teams(client):
    meta = client.get("/api/meta").json()
    assert meta["n_teams"] == 731
    assert len(meta["model_comparison"]) == 5
    teams = client.get("/api/teams").json()
    assert len(teams) == 731
    assert teams[0]["overall"] >= teams[-1]["overall"]


def test_predict_elite_team(client):
    r = client.post("/api/predict", json=LIVERPOOL_LIKE)
    assert r.status_code == 200
    d = r.json()
    assert 80 <= d["overall"] <= 86
    assert d["tier"] == "Gold"
    assert len(d["similar_teams"]) == 5
    assert d["contributions"], "Ridge model should explain its prediction"


def test_real_team_close_to_truth(client):
    teams = client.get("/api/teams").json()
    feats = client.get("/api/meta").json()["features"]
    errors = []
    for t in teams[:50]:
        d = client.post("/api/predict", json={k: t[k] for k in feats}).json()
        errors.append(abs(d["overall"] - t["overall"]))
        assert all(s["name"] != t["name"] for s in d["similar_teams"])  # never "similar to itself"
    assert sum(errors) / len(errors) < 1.5


def test_weak_team_is_lower_tier(client):
    weak = {**LIVERPOOL_LIKE, "Attack": 55, "Midfield": 55, "Defence": 55, "TransferBudget": 0, "IntPrestige": 1}
    d = client.post("/api/predict", json=weak).json()
    assert d["tier"] == "Bronze"


@pytest.mark.parametrize("bad", [
    {**LIVERPOOL_LIKE, "Attack": 150},
    {**LIVERPOOL_LIKE, "Players": 2},
    {k: v for k, v in LIVERPOOL_LIKE.items() if k != "Defence"},
    {**LIVERPOOL_LIKE, "unknown": 1},
])
def test_validation(client, bad):
    assert client.post("/api/predict", json=bad).status_code == 422
