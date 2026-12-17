"use client";
import { useEffect, useState, type FormEvent } from "react";

type Fetcher = (path: string, options?: RequestInit) => Promise<Response>;
type Preview = {
  eligible: boolean;
  estimated_amount: string;
  reasons: string[];
  deductible: string;
  limit: string;
  terms_effective: string;
  rule_version: string;
};
type Report = {
  total: number;
  total_reported: string;
  decided_count: number;
  average_first_decision_hours: string | null;
  flagged_count: number;
  by_state: Record<string, number>;
  by_product: Record<string, number>;
  indicator_counts: Record<string, number>;
  flagged?: { reference: string; indicators: string[] }[];
  from: string;
  to: string;
  scope: string;
};
const labels: Record<string, string> = {
  ABOVE_COVERAGE_LIMIT: "Reported loss exceeds coverage limit",
  NO_EFFECTIVE_TERMS: "No effective coverage snapshot",
  NO_EVIDENCE: "No evidence received",
  REPEATED_LOSS_DATE: "Repeated loss date and coverage",
  OPEN_OVER_SEVEN_DAYS: "Open more than seven days",
  CANCELLED_POLICY: "Policy cancelled",
  OUTSIDE_POLICY_TERM: "Loss outside policy term",
  FUTURE_LOSS_DATE: "Loss date is in the future",
  COVERAGE_MISMATCH: "Coverage does not match",
  UNSUPPORTED_COVERAGE: "Unsupported coverage",
};
const label = (s: string) => labels[s] ?? s.replaceAll("_", " ").toLowerCase();
const money = (s: string) =>
  Number(s).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const date = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

export function ClaimPreview({
  api,
  id,
  coverageCode,
}: {
  api: Fetcher;
  id: string;
  coverageCode: string;
}) {
  const [result, setResult] = useState<Preview | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const r = await api("policies/" + id + "/claim-preview", {
        method: "POST",
        headers: { "X-InsureCore": "1", "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, coverage_code: coverageCode }),
      });
      const body = await r.json();
      if (!r.ok) throw Error(body.error ?? "Preview unavailable");
      setResult(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview unavailable");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="insight-details">
      <summary>Calculate claim estimate</summary>
      <form className="lifecycle-form mt-4" onSubmit={submit}>
        <label>
          Loss date
          <input type="date" name="loss_date" defaultValue={date(0)} required />
        </label>
        <label>
          Reported loss (INR)
          <input
            type="number"
            name="amount"
            min=".01"
            step=".01"
            placeholder="12500.00"
            required
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Calculating…" : "Estimate"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status" className="mt-4 estimate">
          <small>
            {result.eligible ? "ESTIMATED COVERAGE" : "INELIGIBLE PREVIEW"}
          </small>
          <h2>{money(result.estimated_amount)}</h2>
          <p>
            Deductible {money(result.deductible)} · Limit {money(result.limit)}{" "}
            · Terms effective {result.terms_effective}
          </p>
          {result.reasons.length > 0 && (
            <ul>
              {result.reasons.map((r) => (
                <li key={r}>{label(r)}</li>
              ))}
            </ul>
          )}
          <p>Advisory calculation only. No claim is submitted or approved.</p>
        </div>
      )}
    </details>
  );
}

export function ClaimsAnalytics({ api }: { api: Fetcher }) {
  const [from, setFrom] = useState(date(-89)),
    [to, setTo] = useState(date(0));
  const [report, setReport] = useState<Report | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const r = await api(
        "analytics/claims?" + new URLSearchParams({ from, to }),
      );
      const b = await r.json();
      if (!r.ok) throw Error(b.error ?? "Analytics unavailable");
      setReport(b);
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message : "Analytics unavailable");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  function exportReport() {
    if (!report) return;
    const rows: (string | number)[][] = [
      ["Metric", "Group", "Value"],
      ["Date range", "From", report.from],
      ["Date range", "Through", report.to],
      ["Scope", "Portfolio", report.scope],
      ["Summary", "Claim volume", report.total],
      ["Summary", "Reported INR", report.total_reported],
      ["Summary", "Decided", report.decided_count],
      ["Summary", "Average first decision hours", report.average_first_decision_hours ?? ""],
      ["Summary", "Flagged claims", report.flagged_count],
    ];
    for (const [group, values] of [["State", report.by_state], ["Product", report.by_product], ["Indicator", report.indicator_counts]] as const)
      for (const [key, value] of Object.entries(values)) rows.push([group, key, value]);
    const escape = (cell: string | number) => {
      const value = String(cell);
      return '"' + (/^[=+@\-\t\r\n]/.test(value) ? "'" + value : value).replaceAll('"', '""') + '"';
    };
    const csv = rows.map(row => row.map(escape).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
    const a = document.createElement("a");
    a.href=url;
    a.download="insurecore-claims-"+report.from+"-"+report.to+".csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return (
    <section className="lifecycle analytics">
      <div className="section-heading"><h2>Claims analytics</h2><button onClick={exportReport} disabled={!report||busy}>Export aggregate CSV</button></div>
      <form
        className="lifecycle-form mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void refresh();
        }}
      >
        <label>
          From
          <input
            required
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Through
          <input
            required
            type="date"
            value={to}
            min={from}
            max={date(0)}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Loading…" : "Apply range"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <p className="mt-4">
            {report.scope === "all"
              ? "All claims, aggregate view"
              : "Assigned policy claims"}{" "}
            · {report.from} to {report.to}
          </p>
          <div className="analytics-kpis">
            <article>
              <small>Claim volume</small>
              <h2>{report.total}</h2>
            </article>
            <article>
              <small>Reported losses</small>
              <h2>{money(report.total_reported)}</h2>
            </article>
            <article>
              <small>Average time to first decision</small>
              <h2>
                {report.average_first_decision_hours === null
                  ? "—"
                  : report.average_first_decision_hours + " h"}
              </h2>
              <p>{report.decided_count} decided</p>
            </article>
            <article>
              <small>Claims with indicators</small>
              <h2>{report.flagged_count}</h2>
            </article>
          </div>
          <div className="analytics-columns">
            <article>
              <h3>Claims by state</h3>
              {Object.entries(report.by_state).map(([name, count]) => (
                <div key={name} className="analytics-bar">
                  <div>
                    <span>{label(name)}</span>
                    <b>{count}</b>
                  </div>
                  <div className="track">
                    <div
                      style={{
                        width: (100 * count) / Math.max(1, report.total) + "%",
                      }}
                    />
                  </div>
                </div>
              ))}
              {!report.total && <p>No claims in range.</p>}
            </article>
            <article>
              <h3>Claims by product</h3>
              {Object.entries(report.by_product).map(([name, count]) => (
                <div key={name} className="analytics-bar">
                  <div>
                    <span>{name}</span>
                    <b>{count}</b>
                  </div>
                  <div className="track">
                    <div
                      style={{
                        width: (100 * count) / Math.max(1, report.total) + "%",
                      }}
                    />
                  </div>
                </div>
              ))}
            </article>
          </div>
          <article className="mt-4">
            <h3>Review indicators</h3>
            <p>
              Rule-based signals for human review. Indicators may overlap and do
              not establish fraud.
            </p>
            {Object.entries(report.indicator_counts).map(([name, count]) => (
              <div className="indicator" key={name}>
                <span>{label(name)}</span>
                <b>{count}</b>
              </div>
            ))}
            {!report.flagged_count && (
              <p className="mt-2">No indicators detected.</p>
            )}
            {!!report.flagged?.length && (
              <details className="insight-details">
                <summary>Assigned claim references</summary>
                {report.flagged.map((f) => (
                  <div className="indicator flex-wrap" key={f.reference}>
                    <code className="text-xs break-all">{f.reference}</code>
                    <span>{f.indicators.map(label).join(" · ")}</span>
                  </div>
                ))}
              </details>
            )}
          </article>
        </>
      )}
    </section>
  );
}
