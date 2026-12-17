"""Repeat exact-decimal rating and aggregate a bounded batch. No external dependencies."""
from datetime import date, datetime, timezone
from time import perf_counter
from .engine import Rating, rate
from .analytics import Claim, Report, report

if __name__ == "__main__":
    request=Rating(product="AUTO",coverage_code="STANDARD",limit="500000",deductible="5000",starts=date(2026,12,17),as_of=date(2026,12,17))
    start=perf_counter()
    for _ in range(10000):
        assert rate(request)["premium"]=="12375.00"
    print(f"10000 exact rating calculations: {(perf_counter()-start)*1000:.1f} ms")
    t=datetime(2026,12,17,tzinfo=timezone.utc)
    batch=Report(as_of=t,claims=[Claim(reference=str(i),state="review",product="AUTO",amount="12500",limit="500000",created_at=t,first_decision_at=None,evidence_count=0,same_loss_count=1) for i in range(1000)])
    start=perf_counter()
    result=report(batch)
    assert result["total_reported"]=="12500000.00" and result["flagged_count"]==1000
    print(f"1000-record aggregate: {(perf_counter()-start)*1000:.1f} ms")
