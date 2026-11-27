from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

WorkoutType = Literal["Easy", "Long Run", "Tempo", "Intervals", "Recovery", "Race"]


class ParseRunRequest(BaseModel):
    """What the frontend sends: the runner's free-text description."""
    text: str = Field(min_length=3, max_length=500)


class ParsedRun(BaseModel):
    """What the AI must return. Mirrors the runs table / POST /api/runs body."""
    has_distance_and_time: bool = Field(
        description="True only if the text states BOTH a distance and a duration"
    )
    date: str = Field(description="Run date as YYYY-MM-DD")
    distance: float = Field(gt=0, le=200, description="Distance in miles")
    durationSeconds: int = Field(gt=0, le=86400, description="Total time in seconds")
    type: WorkoutType
    notes: str = Field(max_length=200, description="Short note, empty string if none")

    @field_validator("date")
    @classmethod
    def date_is_real(cls, v: str) -> str:
        datetime.strptime(v, "%Y-%m-%d")  # raises ValueError if malformed
        return v
    