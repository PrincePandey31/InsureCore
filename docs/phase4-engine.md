# Assessments 05 and 06

## Premium calculation

All money operations use Python Decimal with two decimal places and ROUND_HALF_UP on outputs. The backend loads the catalogue limit and deductible and PostgreSQL current date before invoking the local service. The input cannot supply an arbitrary premium or rule version. The service validates positive limits, nonnegative deductible below limit, configured coverage codes, configured min/max limit and start date within 0–730 days. A valid input with ineligible business conditions returns reasons; malformed inputs return 422. A failed or malformed Python response causes the business transaction to roll back and the Express API returns 503. No fallback price is used.

Base = coverage limit × annual product rate.
Discount fraction = min(maximum discount, deductible / limit × multiplier).
Premium = max(product minimum premium, base × (1 − discount fraction)).
Amounts are rounded once for the final premium.

Default v2 rules:

| Product | Rate | Minimum |
|---|---:|---:|
| AUTO | 2.5% | 100 INR |
| HOME | 1.2% | 100 INR |
| TRIP | 3.5% | 50 INR |

Maximum discount is 20%, multiplier is 1. For AUTO with limit 500000 and deductible 5000 the base is 12500, discount amount 125 and final premium 12375. The values are invented for assessment purposes; they are not market rates.

Change configuration by copying the rule document to a new versioned filename, changing its version and values, updating the loader in engine.py and the expected default rule assertions/benchmark, and committing the reviewed configuration together with tests. Restart the engine. A configuration failing model validation prevents startup. Old quote rows, including v1 from earlier phases, retain prices/rule version. The 004 trigger disallows updating price-defining fields. Endorsements retain their original Phase 3 behavior of a dated deductible-only change without repricing. A renewal uses the current product rate.

## Claim eligibility and estimate

The API selects the policy coverage snapshot effective at the loss date. Estimate = min(limit, max(0, reported loss − deductible)). The coverage mismatch, future loss, loss outside inclusive policy dates, missing effective terms or cancelled status yield an ineligible estimate of zero. An expired policy with a loss during its recorded term can still be eligible for the preview. No real entitlement, reserve, payment, or approval is recorded. Claim workflow and aggregate limits remain future work.

## Analytics

Input is restricted to 1000 pseudonymous claim rows per report. Time range is inclusive UTC creation date (maximum 366 calendar days), default 90 calendar days, ending no later than today. A range exceeding 1000 rows returns 400 and asks for a narrower range. No sampling or silent truncation occurs. Volume counts by recorded state and product, sum of reported amounts (not payouts), and average time from submission to first recorded decision are calculated. Missing decisions are excluded from duration aggregation and no decided records yields null. Durations use timezone-aware instants.

Review indicators version claim-indicators-v1:

- No effective terms for the loss date and coverage.
- Reported loss exceeds its coverage limit.
- No evidence rows.
- More than one claim on the same policy/loss date/coverage (including claims outside the filter period).
- Submitted/review/appealed and open longer than seven days.

Indicators are nonexclusive. They are human review cues, not a fraud probability or automated underwriting decision. A claims officer receives only assigned-policy data and pseudonymous claim UUIDs for flagged rows. An administrator receives aggregates with no individual references. No customer names, documents, or payment credentials are sent to the Python service. The services bind to loopback and the browser uses the Express same-origin proxy. Production authentication between services is planned for later deployment work.

## API examples

Local service docs: http://127.0.0.1:8181/docs and http://127.0.0.1:8182/docs. Testing from PowerShell while services run:

```powershell
$body = @{product="AUTO";coverage_code="STANDARD";limit="500000";deductible="5000";starts="2026-12-17";as_of="2026-12-17"} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8181/v1/rate" -ContentType "application/json" -Body $body
```

Returns eligible true, premium "12375.00", sandbox-rate-v2 and calculation breakdown. The direct engine endpoint is intentionally a stateless sandbox calculator; only integrated authenticated API results read authoritative data.

Authenticated API:

| Method | Path | Input / scope |
|---|---|---|
| POST | /api/v1/quotes | Existing quote contract; Python rating is authoritative |
| GET | /api/v1/quotes | Existing scope, includes rating_details and rule_version |
| POST | /api/v1/policies/{id}/claim-preview | amount as decimal string, loss_date ISO, coverage_code; holder or assigned claims staff |
| GET | /api/v1/analytics/claims?from=YYYY-MM-DD&to=YYYY-MM-DD | Claims officer or admin; defaults to last 90 days |

POST requires existing HttpOnly session, X-InsureCore header and same-origin checks. Status 400 for malformed input/date ranges, 401 for no session, 403 for denied role, 404 for unassigned resource, 409 for missing coverage snapshot and 503 for transient service failures. For an actual ineligible preview the successful response contains eligible=false and reason codes. The direct Python endpoints return 422 for invalid schema. Benchmark is CPU-only and does not include networking or persistence overhead.
