from fastapi.testclient import TestClient
import pytest
from . import engine, analytics

@pytest.mark.parametrize("app", [engine.app, analytics.app])
def test_probes(app):
    client = TestClient(app)
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/ready").json()["status"] == "ready"

@pytest.mark.parametrize("value,expected", [("10.11","0.11"),(9,"0.00"),(111,"100.00"),(-1,None),("1.001",None)])
def test_preview(value, expected):
    r = TestClient(engine.app).post("/v1/preview",json=dict(amount=value, deductible=10, limit=100))
    if expected is None:
        assert r.status_code == 422
    else:
        assert r.json()["amount"] == expected

def test_volumes():
    client = TestClient(analytics.app)
    assert client.post("/v1/volumes",json={"states":["review"]*2}).json() == {"total":2,"counts":{"review":2}}
    assert client.post("/v1/volumes",json={"states":["bad"]}).status_code == 422
