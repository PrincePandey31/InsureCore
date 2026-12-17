from typing import Literal
from collections import Counter
from pydantic import BaseModel, ConfigDict, Field
from .base import service

app = service("Claims analytics")

class Batch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    states: list[Literal["submitted","review","approved","rejected","appealed","settled"]] = Field(max_length=1000)

@app.post("/v1/volumes")
def volumes(batch: Batch):
    return {"total": len(batch.states), "counts": dict(Counter(batch.states))}
