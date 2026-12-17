"use client";
import { useEffect, useState, type FormEvent } from "react";
import { ClaimPreview } from "./insights";
import {SearchFilter,Pager,PAGE_SIZE} from "./records-tools";
import {matchRecord} from "./navigation";
type Fetcher = (path: string, options?: RequestInit) => Promise<Response>;
type Coverage = {
  code: string;
  name: string;
  coverage: { limit_amount: string; deductible: string }[];
};
type Quote = {
  id: string;
  product: string;
  state: string;
  start_date: string;
  end_date: string;
  premium: string;
  rule_version: string;
  rating_details: {
    annual_rate: string;
    base_premium: string;
    discount_amount: string;
    minimum_applied: boolean;
  } | null;
  reason: string | null;
  limit_amount: string;
  deductible: string;
  renewal: boolean;
};
type Policy = {
  id: string;
  number: string;
  product: string;
  start_date: string;
  end_date: string;
  status: string;
  deductible: string | null;
  limit_amount: string | null;
  coverage_code: string | null;
  terms: { effective: string; deductible: string }[];
};
type Endorsement = {
  id: string;
  number: string;
  state: string;
  effective: string;
  deductible: string;
  reason: string;
  decision_reason: string | null;
};
const today = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
const money = (value: string | null) =>
  value === null
    ? "Unavailable"
    : Number(value).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
      });
const payload = (body: unknown) => ({
  method: "POST",
  headers: { "X-InsureCore": "1", "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
export default function Lifecycle({
  role,
  api,
  onChange,
  section,
}: {
  role: string;
  api: Fetcher;
  onChange: () => Promise<void>;
  section:"policies"|"quotes"|"endorsements";
}) {
  const [quotes, setQuotes] = useState<Quote[]>([]),
    [policies, setPolicies] = useState<Policy[]>([]),
    [endorsements, setEndorsements] = useState<Endorsement[]>([]);
  const [products, setProducts] = useState<Coverage[]>([]),
    [customers, setCustomers] = useState<{ id: string; email: string }[]>([]);
  const tab=section;
  const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[page,setPage]=useState(0);
  const [busy, setBusy] = useState(true),
    [message, setMessage] = useState("");
  const [active, setActive] = useState<string | null>(null),
    [reason, setReason] = useState("");
  const submitter = ["holder", "agent"].includes(role);
  const underwriter = role === "underwriter";
  const [key, setKey] = useState<string>("");
  async function get(path: string) {
    const r = await api(path);
    if (!r.ok) throw Error("Unable to load " + path);
    return r.json();
  }
  async function load() {
    const [q, p, e, c] = await Promise.all([
      get("quotes"),
      get("policies"),
      get("endorsements"),
      get("products"),
    ]);
    setQuotes(q);
    setPolicies(p);
    setEndorsements(e);
    setProducts(c.data);
    if (role === "agent") setCustomers(await get("customers"));
  }
  async function run(fn: () => Promise<void>) {
    setMessage("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    setKey(crypto.randomUUID());
    void run(load);
  }, []);
  async function change(path: string, body: unknown) {
    const r = await api(path, payload(body));
    if (!r.ok) {
      const error = await r.json().catch(() => ({ error: "Request failed" }));
      throw Error(error.error ?? "Request failed");
    }
    await load();
    await onChange();
    setMessage("Saved successfully.");
    setActive(null);
    setReason("");
    setKey(crypto.randomUUID());
  }
  function decide(path: string, approve: boolean) {
    void run(() => change(path, { approve, reason }));
  }
  function form(
    e: FormEvent<HTMLFormElement>,
    path: string,
    convert: (data: Record<string, FormDataEntryValue>) => unknown,
  ) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    void run(() => change(path, convert(data)));
  }
  const filteredQuotes=quotes.filter(q=>(filter==="all"||q.state===filter)&&matchRecord(query,q.id,q.product,q.state,q.rule_version));
  const filteredPolicies=policies.filter(p=>(filter==="all"||p.status===filter)&&matchRecord(query,p.number,p.product,p.status));
  const filteredEndorsements=endorsements.filter(e=>(filter==="all"||e.state===filter)&&matchRecord(query,e.number,e.reason,e.state));
  const count=tab==="quotes"?filteredQuotes.length:tab==="policies"?filteredPolicies.length:filteredEndorsements.length
  const loaded=tab==="quotes"?quotes.length:tab==="policies"?policies.length:endorsements.length
  const offset=Math.min(page,Math.max(0,Math.ceil(count/PAGE_SIZE)-1))*PAGE_SIZE;
  return (
    <section className="lifecycle">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto">{tab==="policies"?"Policy portfolio":tab==="quotes"?"Quote management":"Endorsement management"}</h2>
        <button disabled={busy} onClick={() => void run(load)}>
          Refresh
        </button>
      </div>
      <SearchFilter query={query} onQuery={v=>{setQuery(v);setPage(0)}} filter={filter} onFilter={v=>{setFilter(v);setPage(0)}} options={tab==="quotes"?["pending","approved","rejected","issued"]:tab==="endorsements"?["pending","approved","rejected"]:["issued","cancelled","expired"]} placeholder={tab==="policies"?"Search policy or product":tab==="quotes"?"Search quote or product":"Search policy or reason"}/>
      {message && (
        <p role="status" className="mt-3">
          {message}
        </p>
      )}
      {tab === "quotes" && (
        <>
          {submitter && (
            <article className="mt-3">
              <h3>Request a quote</h3>
              <form
                className="lifecycle-form"
                onSubmit={(e) =>
                  form(e, "quotes", (data) => ({
                    ...data,
                    coverage_code: "STANDARD",
                    request_key: key,
                  }))
                }
              >
                {role === "agent" && (
                  <label>
                    Assigned customer
                    <select name="holder" required>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.email}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Product
                  <select name="product" required>
                    {products.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Policy start
                  <input
                    name="starts"
                    type="date"
                    min={today()}
                    defaultValue={today()}
                    required
                  />
                </label>
                <button disabled={busy || !key} className="primary">
                  Request quote
                </button>
              </form>
              <p className="mt-2">
                The Python engine calculates an annual sandbox premium using the
                product rule and deductible. Underwriting approval is required.
              </p>
            </article>
          )}
          {filteredQuotes.slice(offset,offset+PAGE_SIZE).map((q) => (
            <article key={q.id} data-record-id={q.id} className="mt-3">
              <div className="flex flex-wrap gap-4 items-center">
                <div className="mr-auto">
                  <small>
                    {q.renewal ? "Renewal" : "New quote"} · <span className={"status-chip "+q.state}>{q.state}</span>
                  </small>
                  <h2>
                    {q.product} · {money(q.premium)}
                  </h2>
                  <p>
                    {q.start_date} – {q.end_date} · Limit{" "}
                    {money(q.limit_amount)} · Deductible {money(q.deductible)}
                  </p>
                  <p>Rule {q.rule_version}</p>
                  {q.rating_details && (
                    <details className="insight-details">
                      <summary>Pricing breakdown</summary>
                      <p>
                        Base {money(q.rating_details.base_premium)} · Deductible
                        discount {money(q.rating_details.discount_amount)}
                      </p>
                      <p>
                        Annual rate {Number(q.rating_details.annual_rate) * 100}
                        %
                        {q.rating_details.minimum_applied
                          ? " · Minimum premium applied"
                          : ""}
                      </p>
                    </details>
                  )}
                  {q.reason && <p>Decision: {q.reason}</p>}
                </div>
                {q.state === "approved" && submitter && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      void run(() => change("quotes/" + q.id + "/issue", {}))
                    }
                  >
                    Issue policy
                  </button>
                )}
                {q.state === "pending" && underwriter && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      setActive(q.id);
                      setReason("");
                    }}
                  >
                    Review quote
                  </button>
                )}
              </div>
              {active === q.id && underwriter && (
                <div className="lifecycle-form mt-4">
                  <label>
                    Decision reason
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={300}
                    />
                  </label>
                  <button
                    disabled={busy || reason.trim().length < 3}
                    className="primary"
                    onClick={() => decide("quotes/" + q.id + "/decision", true)}
                  >
                    Approve
                  </button>
                  <button
                    disabled={busy || reason.trim().length < 3}
                    onClick={() =>
                      decide("quotes/" + q.id + "/decision", false)
                    }
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}
          {!filteredQuotes.length && <p className="mt-3">No matching quotes.</p>}
        </>
      )}
      {tab === "policies" && (
        <>
          {filteredPolicies.slice(offset,offset+PAGE_SIZE).map((p) => (
            <article key={p.id} data-record-id={p.id} className="mt-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="mr-auto">
                  <small>
                    {p.product} · <span className={"status-chip "+p.status}>{p.status}</span>
                  </small>
                  <h3 className="break-all">{p.number}</h3>
                  <p>
                    {p.start_date} – {p.end_date}
                  </p>
                  <p>
                    Limit {money(p.limit_amount)} · Deductible{" "}
                    {money(p.deductible)}
                  </p>
                </div>
                {submitter && p.status === "issued" && (
                  <>
                    <button
                      disabled={busy || !key}
                      onClick={() =>
                        void run(() =>
                          change("policies/" + p.id + "/renew", {
                            request_key: key,
                          }),
                        )
                      }
                    >
                      Request renewal
                    </button>
                    <button onClick={() => setActive(p.id)}>
                      Change deductible
                    </button>
                  </>
                )}
              </div>
              {["holder", "claims"].includes(role) && p.coverage_code && (
                <ClaimPreview
                  api={api}
                  id={p.id}
                  coverageCode={p.coverage_code}
                />
              )}
              {p.terms.length > 1 && (
                <div className="mt-4">
                  <b>Coverage history</b>
                  {p.terms.map((t) => (
                    <p key={t.effective}>
                      {t.effective} · {money(t.deductible)} deductible
                    </p>
                  ))}
                </div>
              )}
              {active === p.id && submitter && (
                <form
                  className="lifecycle-form mt-4"
                  onSubmit={(e) =>
                    form(e, "policies/" + p.id + "/endorsements", (data) => ({
                      ...data,
                      request_key: key,
                    }))
                  }
                >
                  <label>
                    Effective date
                    <input
                      required
                      type="date"
                      name="effective"
                      max={p.end_date}
                    />
                  </label>
                  <label>
                    New deductible
                    <input
                      required
                      type="number"
                      step=".01"
                      min="0"
                      name="deductible"
                    />
                  </label>
                  <label>
                    Reason
                    <input
                      required
                      minLength={3}
                      maxLength={300}
                      name="reason"
                    />
                  </label>
                  <button disabled={busy || !key} className="primary">
                    Submit endorsement
                  </button>
                </form>
              )}
            </article>
          ))}
          {!filteredPolicies.length && <p className="mt-3">No policies available.</p>}
        </>
      )}
      {tab === "endorsements" && (
        <>
          {filteredEndorsements.slice(offset,offset+PAGE_SIZE).map((e) => (
            <article key={e.id} className="mt-3">
              <div className="flex flex-wrap gap-3 items-center">
                <div className="mr-auto">
                  <span className={"status-chip "+e.state}>{e.state}</span>
                  <h3 className="break-all">{e.number}</h3>
                  <p>
                    Change deductible to {money(e.deductible)} effective{" "}
                    {e.effective}
                  </p>
                  <p>
                    {e.reason}
                    {e.decision_reason ? " · " + e.decision_reason : ""}
                  </p>
                </div>
                {underwriter && e.state === "pending" && (
                  <button
                    onClick={() => {
                      setActive(e.id);
                      setReason("");
                    }}
                  >
                    Review
                  </button>
                )}
              </div>
              {active === e.id && underwriter && (
                <div className="lifecycle-form">
                  <label>
                    Decision reason
                    <input
                      value={reason}
                      onChange={(v) => setReason(v.target.value)}
                      maxLength={300}
                    />
                  </label>
                  <button
                    className="primary"
                    disabled={busy || reason.trim().length < 3}
                    onClick={() =>
                      decide("endorsements/" + e.id + "/decision", true)
                    }
                  >
                    Approve
                  </button>
                  <button
                    disabled={busy || reason.trim().length < 3}
                    onClick={() =>
                      decide("endorsements/" + e.id + "/decision", false)
                    }
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}
          {!filteredEndorsements.length && (
            <p className="mt-3">No endorsement requests.</p>
          )}
        </>
      )}
      <Pager page={page} count={count} loaded={loaded} onPage={setPage}/>
    </section>
  );
}
