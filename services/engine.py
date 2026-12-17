from decimal import Decimal
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field
from .base import service

app = service("Premium engine")
Money = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)]

class Loss(BaseModel):
    model_config = ConfigDict(extra="forbid")
    amount: Money
    deductible: Money
    limit: Money = Field(gt=0)

@app.post("/v1/preview")
def preview(loss: Loss):
    result = min(loss.limit, max(Decimal(0), loss.amount - loss.deductible))
    return {"amount": format(result, ".2f"), "rule": "preview-v1"}
