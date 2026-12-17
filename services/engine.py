from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
from .base import service

app = service("Premium engine")
Money = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)]
Rate = Annotated[Decimal, Field(ge=0, le=1)]

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")

class ProductRule(Strict):
    annual_rate: Annotated[Decimal, Field(gt=0, le=1)]
    minimum_premium: Annotated[Money, Field(gt=0)]
    minimum_limit: Annotated[Money, Field(gt=0)]
    maximum_limit: Annotated[Money, Field(gt=0)]
    coverage_codes: list[str] = Field(min_length=1, max_length=32)

    @model_validator(mode="after")
    def validate_limits(self):
        if self.maximum_limit < self.minimum_limit:
            raise ValueError("Invalid limit range")
        return self

class Rules(Strict):
    version: str = Field(pattern=r"^sandbox-rate-v[1-9][0-9]*$")
    maximum_advance_days: int = Field(ge=0, le=730)
    deductible_discount_multiplier: Rate
    maximum_discount: Rate
    products: dict[str, ProductRule]

# Versioned, reviewed configuration. Invalid files fail startup.
RULES = Rules.model_validate_json(
    (Path(__file__).parent / "rules" / "sandbox-rate-v2.json").read_text(encoding="utf-8")
)

def money(amount: Decimal) -> str:
    return format(amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), ".2f")

class Rating(Strict):
    product: str = Field(min_length=1, max_length=32)
    coverage_code: str = Field(min_length=1, max_length=32)
    limit: Annotated[Money, Field(gt=0)]
    deductible: Money
    starts: date
    as_of: date

@app.post("/v1/rate")
def rate(value: Rating):
    reasons = []
    cfg = RULES.products.get(value.product)
    if cfg is None or value.coverage_code not in cfg.coverage_codes:
        reasons.append("UNSUPPORTED_COVERAGE")
    elif not cfg.minimum_limit <= value.limit <= cfg.maximum_limit:
        reasons.append("LIMIT_OUT_OF_RANGE")
    if value.deductible >= value.limit:
        reasons.append("DEDUCTIBLE_NOT_BELOW_LIMIT")
    if not 0 <= (value.starts - value.as_of).days <= RULES.maximum_advance_days:
        reasons.append("START_DATE_OUT_OF_RANGE")
    result = {"eligible": not reasons, "reasons": reasons, "rule_version": RULES.version}
    if reasons:
        return {**result, "premium": None, "breakdown": None}
    discount = min(RULES.maximum_discount,
                   value.deductible / value.limit * RULES.deductible_discount_multiplier)
    base = value.limit * cfg.annual_rate
    discounted = base * (1 - discount)
    premium = max(cfg.minimum_premium, discounted)
    return {**result, "premium": money(premium), "breakdown": {
        "annual_rate": str(cfg.annual_rate), "base_premium": money(base),
        "discount_fraction": format(discount.quantize(Decimal("0.00000001"), rounding=ROUND_HALF_UP), "f"),
        "discount_amount": money(base - discounted),
        "minimum_premium": money(cfg.minimum_premium),
        "minimum_applied": discounted < cfg.minimum_premium
    }}

class Loss(Strict):
    amount: Money
    deductible: Money
    limit: Annotated[Money, Field(gt=0)]

@app.post("/v1/preview")
def preview(loss: Loss):
    # Compatibility endpoint from Phase 1.
    result = min(loss.limit, max(Decimal(0), loss.amount - loss.deductible))
    return {"amount": money(result), "rule": "preview-v1"}

class ClaimInput(Strict):
    amount: Annotated[Money, Field(gt=0)]
    deductible: Money
    limit: Annotated[Money, Field(gt=0)]
    policy_start: date
    policy_end: date
    terms_effective: date
    loss_date: date
    as_of: date
    policy_status: Literal["issued", "expired", "cancelled"]
    coverage_matches: bool

    @model_validator(mode="after")
    def valid_terms(self):
        if self.policy_end < self.policy_start or not self.policy_start <= self.terms_effective <= self.policy_end:
            raise ValueError("Invalid policy dates")
        if self.deductible >= self.limit:
            raise ValueError("Invalid deductible")
        return self

@app.post("/v1/claim-preview")
def claim_preview(value: ClaimInput):
    reasons = []
    if value.policy_status == "cancelled":
        reasons.append("CANCELLED_POLICY")
    if not value.policy_start <= value.loss_date <= value.policy_end:
        reasons.append("OUTSIDE_POLICY_TERM")
    if value.loss_date > value.as_of:
        reasons.append("FUTURE_LOSS_DATE")
    if value.loss_date < value.terms_effective:
        reasons.append("NO_EFFECTIVE_TERMS")
    if not value.coverage_matches:
        reasons.append("COVERAGE_MISMATCH")
    after = max(Decimal(0), value.amount - value.deductible)
    return {
        "eligible": not reasons, "reasons": reasons,
        "estimated_amount": money(min(value.limit, after)) if not reasons else "0.00",
        "amount": money(value.amount), "limit": money(value.limit), "deductible": money(value.deductible),
        "terms_effective": value.terms_effective.isoformat(), "rule_version": "sandbox-claim-v1",
        "advisory": True
    }
