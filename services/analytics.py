from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated, Literal
from collections import Counter
from pydantic import BaseModel, ConfigDict, Field, AwareDatetime, model_validator
from .base import service

app = service("Claims analytics")
State = Literal["submitted","review","approved","rejected","appealed","settled"]
Money = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)]
class Batch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    states: list[State] = Field(max_length=1000)

@app.post("/v1/volumes")
def volumes(batch: Batch):
    return {"total": len(batch.states), "counts": dict(Counter(batch.states))}

class Claim(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reference: str = Field(min_length=1, max_length=64)
    state: State
    product: str = Field(min_length=1, max_length=32)
    amount: Money
    limit: Money | None
    created_at: AwareDatetime
    first_decision_at: AwareDatetime | None
    evidence_count: int = Field(ge=0)
    same_loss_count: int = Field(ge=1)

    @model_validator(mode="after")
    def valid_dates(self):
        if self.first_decision_at and self.first_decision_at < self.created_at:
            raise ValueError("Decision precedes submission")
        return self

class Report(BaseModel):
    model_config = ConfigDict(extra="forbid")
    claims: list[Claim] = Field(max_length=1000)
    as_of: AwareDatetime

    @model_validator(mode="after")
    def valid_as_of(self):
        if any(c.created_at > self.as_of or (c.first_decision_at and c.first_decision_at > self.as_of) for c in self.claims):
            raise ValueError("Future event")
        if len({c.reference for c in self.claims}) != len(self.claims):
            raise ValueError("Duplicate references")
        return self

def duration_hours(delta: timedelta) -> Decimal:
    return (Decimal(delta.days * 86400 + delta.seconds) + Decimal(delta.microseconds) / 1000000) / 3600

@app.post("/v1/report")
def report(batch: Report):
    flags = Counter()
    flagged = []
    durations = []
    for c in batch.claims:
        codes = []
        if c.limit is None:
            codes.append("NO_EFFECTIVE_TERMS")
        elif c.amount > c.limit:
            codes.append("ABOVE_COVERAGE_LIMIT")
        if c.evidence_count == 0:
            codes.append("NO_EVIDENCE")
        if c.same_loss_count > 1:
            codes.append("REPEATED_LOSS_DATE")
        if c.state in ("submitted","review","appealed") and batch.as_of - c.created_at > timedelta(days=7):
            codes.append("OPEN_OVER_SEVEN_DAYS")
        if codes:
            flags.update(codes)
            flagged.append({"reference": c.reference, "indicators": codes})
        if c.first_decision_at:
            durations.append(duration_hours(c.first_decision_at-c.created_at))
    average = (sum(durations) / len(durations)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if durations else None
    return {"total": len(batch.claims),
            "by_state": dict(Counter(c.state for c in batch.claims)),
            "by_product": dict(Counter(c.product for c in batch.claims)),
            "total_reported": format(sum((c.amount for c in batch.claims), Decimal(0)), ".2f"),
            "decided_count": len(durations), "average_first_decision_hours": str(average) if average is not None else None,
            "flagged_count": len(flagged), "indicator_counts": dict(flags), "flagged": flagged,
            "rule_version": "claim-indicators-v1", "advisory": True}
