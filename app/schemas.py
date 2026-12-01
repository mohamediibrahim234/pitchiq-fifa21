"""Request / response models. Ranges follow the FIFA 21 team dataset (with some headroom)."""
from pydantic import BaseModel, ConfigDict, Field


class TeamStats(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "Attack": 83, "Midfield": 79, "Defence": 79, "TransferBudget": 80_000_000,
                "DomesticPrestige": 7, "IntPrestige": 7, "Players": 33, "AllTeamAverageAge": 23.6,
            }
        },
    )

    Attack: int = Field(..., ge=40, le=99, description="Attack rating")
    Midfield: int = Field(..., ge=40, le=99, description="Midfield rating")
    Defence: int = Field(..., ge=40, le=99, description="Defence rating")
    TransferBudget: float = Field(..., ge=0, le=500_000_000, description="Transfer budget in EUR")
    DomesticPrestige: int = Field(..., ge=1, le=10, description="Domestic prestige (1-10)")
    IntPrestige: int = Field(..., ge=1, le=10, description="International prestige (1-10)")
    Players: int = Field(..., ge=11, le=60, description="Squad size")
    AllTeamAverageAge: float = Field(..., ge=16, le=40, description="Average age of the whole squad")


class SimilarTeam(BaseModel):
    name: str
    league: str
    overall: int
    distance: float


class Contribution(BaseModel):
    feature: str
    value: float


class PredictionResponse(BaseModel):
    overall: float
    overall_rounded: int
    tier: str
    percentile: float
    rank_estimate: int
    similar_teams: list[SimilarTeam]
    contributions: list[Contribution]


class HealthResponse(BaseModel):
    app: str
    status: str
    model_loaded: bool
    model: str | None = None
    test_r2: float | None = None
