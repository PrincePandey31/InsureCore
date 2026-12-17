from fastapi.testclient import TestClient
import pytest
from . import engine, analytics

rating = TestClient(engine.app)
reports = TestClient(analytics.app)
def rate(**updates):
    return rating.post("/v1/rate", json={**dict(product="AUTO",coverage_code="STANDARD",limit="500000",deductible="5000",starts="2026-12-17",as_of="2026-12-17"), **updates})

def test_rate():
    r = rate().json()
    assert r["eligible"] and r["premium"] == "12375.00"
    assert r["rule_version"] == "sandbox-rate-v2"
    assert r["breakdown"]["base_premium"] == "12500.00"

@pytest.mark.parametrize("updates,premium", [
    ({"product":"HOME","limit":"2000000","deductible":"10000"},"23880.00"),
    ({"product":"TRIP","limit":"100000","deductible":"1000"},"3465.00"),
    ({"limit":"1000","deductible":"999"},"100.00"),
    ({"limit":"501001.01","deductible":"5000.01"},"12400.03"),
])
def test_rates(updates,premium):
    assert rate(**updates).json()["premium"] == premium

@pytest.mark.parametrize("updates,reason", [
    ({"starts":"2026-12-16"},"START_DATE_OUT_OF_RANGE"),
    ({"starts":"2030-01-01"},"START_DATE_OUT_OF_RANGE"),
    ({"deductible":"500000"},"DEDUCTIBLE_NOT_BELOW_LIMIT"),
    ({"product":"OTHER"},"UNSUPPORTED_COVERAGE"),
    ({"coverage_code":"MISSING"},"UNSUPPORTED_COVERAGE"),
    ({"limit":"999"},"LIMIT_OUT_OF_RANGE"),
])
def test_ineligible(updates,reason):
    r=rate(**updates).json()
    assert not r["eligible"] and r["premium"] is None and reason in r["reasons"]

@pytest.mark.parametrize("updates", [{"limit":"NaN"},{"deductible":"-1"},{"limit":"100.001"},{"starts":"invalid"},{"extra":1}])
def test_rating_validation(updates):
    assert rate(**updates).status_code == 422

def claim(**updates):
    return rating.post("/v1/claim-preview",json={**dict(amount="900.55",limit="500",deductible="100",policy_start="2026-01-01",policy_end="2026-12-31",terms_effective="2026-01-01",loss_date="2026-01-01",as_of="2026-12-31",policy_status="issued",coverage_matches=True),**updates})

@pytest.mark.parametrize("updates,estimate",[
    ({},"500.00"),({"amount":"90"},"0.00"),({"amount":"199.99"},"99.99"),({"loss_date":"2026-12-31","policy_status":"expired"},"500.00")
])
def test_claim(updates,estimate):
    r=claim(**updates).json()
    assert r["eligible"] and r["estimated_amount"]==estimate

@pytest.mark.parametrize("updates,reason",[
    ({"loss_date":"2025-12-31"},"OUTSIDE_POLICY_TERM"),({"loss_date":"2026-05-01","as_of":"2026-04-30"},"FUTURE_LOSS_DATE"),
    ({"coverage_matches":False},"COVERAGE_MISMATCH"),({"policy_status":"cancelled"},"CANCELLED_POLICY"),
    ({"terms_effective":"2026-02-01"},"NO_EFFECTIVE_TERMS")
])
def test_claim_denied(updates,reason):
    r=claim(**updates).json()
    assert not r["eligible"] and r["estimated_amount"]=="0.00" and reason in r["reasons"]

def test_invalid_snapshot():
    assert claim(deductible="500").status_code==422

def sample(**updates):
    return {**dict(reference="A",state="review",product="AUTO",amount="200",limit="100",created_at="2026-12-01T00:00:00Z",first_decision_at=None,evidence_count=0,same_loss_count=2),**updates}

def report(claims):
    return reports.post("/v1/report",json={"claims":claims,"as_of":"2026-12-17T00:00:00Z"})

def test_report():
    r=report([sample(),sample(reference="B",state="approved",amount="20.11",limit="100",first_decision_at="2026-12-02T12:30:00Z",same_loss_count=1,evidence_count=1)]).json()
    assert r["total"]==2 and r["total_reported"]=="220.11"
    assert r["average_first_decision_hours"]=="36.50" and r["flagged_count"]==1
    assert len(r["flagged"][0]["indicators"])==4

def test_empty():
    r=report([]).json()
    assert r["total"]==0 and r["average_first_decision_hours"] is None

@pytest.mark.parametrize("claims",[
    [sample(),sample()], [sample(first_decision_at="2026-11-30T00:00:00Z")],
    [sample(created_at="2027-01-01T00:00:00Z")], [sample(state="unknown")], [sample(limit="-1")],
    [sample(reference=str(i)) for i in range(1001)]
])
def test_report_validation(claims):
    assert report(claims).status_code==422
