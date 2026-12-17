"use client";
import { useState, useEffect, type FormEvent } from "react";

import {SearchFilter,Pager,PAGE_SIZE} from "./records-tools";
import {matchRecord} from "./navigation";
type Fetcher = (path: string, options?: RequestInit) => Promise<Response>;
type Policy = {
  id: string;
  number: string;
  coverage_code: string | null;
  start_date: string;
  end_date: string;
};
type Evidence = {
  id: string;
  media_type: string;
  uploaded: boolean;
  reviewed: boolean;
};
type Claim = {
  id: string;
  number: string;
  state: string;
  managed: boolean;
  product: string;
  loss_date: string;
  amount: string;
  description: string | null;
  estimate: string | null;
  approved_amount: string | null;
  identity_verified: boolean;
  payment_id: string | null;
  payment_state: string | null;
  payment_attempt: number | null;
  evidence: Evidence[] | null;
  decision_reason: string | null;
  appeal_reason: string | null;
  appealed_before: boolean;
};
type Notification = {
  id: string;
  claim: string;
  event: string;
  channel: string;
  state: string;
  attempts: number;
};
const money = (n: string | null) =>
  n === null
    ? "—"
    : Number(n).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const today = () => new Date().toISOString().slice(0, 10);
const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", "X-InsureCore": "1" },
  body: JSON.stringify(body),
});
async function json(api: Fetcher, path: string, options?: RequestInit) {
  const r = await api(path, options);
  const value = await r.json().catch(() => ({ error: "Request failed" }));
  if (!r.ok) throw Error(value.error ?? "Request failed");
  return value;
}
export function ClaimsWorkspace({
  role,
  api,
  onChange,
}: {
  role: string;
  api: Fetcher;
  onChange: () => Promise<void>;
}) {
  const [policies, setPolicies] = useState<Policy[]>([]),
    [claims, setClaims] = useState<Claim[]>([]);
  const [busy, setBusy] = useState(true),
    [message, setMessage] = useState(""),
    [filter, setFilter] = useState(role==="underwriter"?"appealed":role==="finance"?"approved":"all");
  const [query,setQuery]=useState(""),[page,setPage]=useState(0);
  const [active, setActive] = useState<string | null>(null),
    [reason, setReason] = useState("");
  async function load() {
    const c = await json(api, "claims");
    setClaims(c);
    if (role === "holder") setPolicies(await json(api, "policies"));
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(load);
  }, []);
  async function change(path: string, body: Record<string, unknown> = {}) {
    const result = await json(
      api,
      path,
      post({ ...body, request_key: crypto.randomUUID() }),
    );
    await load();
    await onChange();
    setActive(null);
    setReason("");
    setMessage(
      result.matched === false
        ? "Synthetic identity did not match. Retry with the match scenario."
        : result.outcome === "failed"
          ? "Simulated payment failed. Retry the settlement."
          : "Saved successfully.",
    );
  }
  function act(path: string, body: Record<string, unknown> = {}) {
    void run(() => change(path, body));
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const p = policies.find((p) => p.id === values.policy);
    if (!p?.coverage_code) {
      setMessage("Select a policy with coverage.");
      return;
    }
    act("claims", { ...values, coverage_code: p.coverage_code });
  }
  function upload(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = new FormData(form).get("evidence");
    if (!(file instanceof File) || file.size < 1 || file.size > 1048576) {
      setMessage("Choose a file up to 1 MiB.");
      return;
    }
    const kind =
      file.type ||
      ({
        txt: "text/plain",
        pdf: "application/pdf",
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
      }[file.name.split(".").pop()?.toLowerCase() ?? ""] ??
        "");
    void run(async () => {
      await json(api, "claims/" + id + "/evidence", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Evidence-Type": kind,
          "X-InsureCore": "1",
        },
        body: file,
      });
      form.reset();
      await load();
      setMessage("Evidence uploaded.");
    });
  }
  function download(d: Evidence) {
    void run(async () => {
      const r = await api("documents/" + d.id);
      if (!r.ok) throw Error("Evidence unavailable");
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download =
        "claim-evidence." +
        ({
          "text/plain": "txt",
          "application/pdf": "pdf",
          "image/png": "png",
          "image/jpeg": "jpg",
        }[d.media_type] ?? "bin");
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  const visible = claims.filter((c) => (filter === "all" || c.state === filter)&&matchRecord(query,c.id,c.number,c.product,c.description,c.state,c.payment_state));
  const offset=Math.min(page,Math.max(0,Math.ceil(visible.length/PAGE_SIZE)-1))*PAGE_SIZE;
  return (
    <section className="lifecycle">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="mr-auto">
          {role === "holder" ? "My claims" : "Claims workspace"}
        </h2>
        <button disabled={busy} onClick={() => void run(load)}>
          Refresh
        </button>
      </div>
      {message && (
        <p role="status" className="mt-3">
          {message}
        </p>
      )}
      {role === "holder" && (
        <article className="mt-4">
          <h3>Submit a claim</h3>
          <form className="lifecycle-form" onSubmit={submit}>
            <label>
              Policy
              <select name="policy" required>
                <option value="">Select policy</option>
                {policies
                  .filter((p) => p.coverage_code)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.number}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Loss date
              <input
                name="loss_date"
                type="date"
                required
                max={today()}
                defaultValue={today()}
              />
            </label>
            <label>
              Reported loss (INR)
              <input
                name="amount"
                type="number"
                min=".01"
                step=".01"
                required
              />
            </label>
            <label>
              Description
              <input
                name="description"
                required
                minLength={3}
                maxLength={1000}
                placeholder="Describe synthetic incident"
              />
            </label>
            <button disabled={busy} className="primary">
              Submit claim
            </button>
          </form>
          <p className="mt-2">
            Use synthetic information. One managed claim per policy, coverage
            and loss date.
          </p>
        </article>
      )}
      <SearchFilter query={query} onQuery={v=>{setQuery(v);setPage(0)}} filter={filter} onFilter={v=>{setFilter(v);setPage(0)}} options={["submitted","review","approved","rejected","appealed","settled"]} placeholder="Search claim, policy or product"/>
      {!visible.length && <p className="mt-4">No claims in this view.</p>}
      {visible.slice(offset,offset+PAGE_SIZE).map((c) => (
        <article key={c.id} data-record-id={c.id} className="mt-3 claim-card">
          <div className="flex items-start flex-wrap gap-3">
            <div className="mr-auto">
              <small>
                <span className={"status-chip "+c.state}>{c.state}</span> · {c.product}
              </small>
              <h3 className="break-all">{c.number}</h3>
              <p>
                Loss {c.loss_date} · Reported {money(c.amount)}
              </p>
              <p className="text-xs break-all">Claim {c.id}</p>
            </div>
            {c.payment_state && (
              <span className="tag">
                Payment: {c.payment_state} · attempt {c.payment_attempt}
              </span>
            )}
          </div>
          {!c.managed ? (
            <p className="mt-2">Historical demo claim — read-only workflow.</p>
          ) : (
            <>
              <p className="mt-3">{c.description}</p>
              <div className="claim-metrics">
                <div>
                  <small>Calculated estimate</small>
                  <h2>{money(c.estimate)}</h2>
                </div>
                <div>
                  <small>Approved amount</small>
                  <h2>{money(c.approved_amount)}</h2>
                </div>
                <div>
                  <small>Mock identity</small>
                  <h2>{c.identity_verified ? "Verified" : "Pending"}</h2>
                </div>
              </div>
              {c.decision_reason && <p>Decision: {c.decision_reason}</p>}
              {c.appeal_reason && <p>Appeal: {c.appeal_reason}</p>}
              {["holder", "claims", "underwriter"].includes(role) &&
                !!c.evidence?.length && (
                  <div className="mt-3">
                    <b>Evidence</b>
                    {c.evidence.map((d) => (
                      <div
                        className="indicator flex-wrap items-center"
                        key={d.id}
                      >
                        <span>
                          {d.media_type} ·{" "}
                          {d.reviewed ? "Reviewed" : "Awaiting review"}
                        </span>
                        <div className="flex gap-2">
                          <button disabled={busy} onClick={() => download(d)}>
                            Download
                          </button>
                          {role === "claims" &&
                            !d.reviewed &&
                            ["submitted", "review", "appealed"].includes(
                              c.state,
                            ) && (
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void run(async () => {
                                    await json(
                                      api,
                                      "documents/" + d.id,
                                      post({}),
                                    );
                                    await load();
                                  })
                                }
                              >
                                Mark reviewed
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              {role === "holder" &&
                ["submitted", "review", "appealed"].includes(c.state) && (
                  <form
                    className="lifecycle-form mt-3"
                    onSubmit={(e) => upload(e, c.id)}
                  >
                    <label>
                      Evidence (TXT, PDF, PNG or JPEG)
                      <input
                        required
                        name="evidence"
                        type="file"
                        accept=".txt,.pdf,.png,.jpg,.jpeg"
                      />
                    </label>
                    <button disabled={busy}>Upload evidence</button>
                  </form>
                )}
              <div className="flex flex-wrap gap-2 mt-4">
                {role === "holder" &&
                  c.state === "submitted" &&
                  !c.identity_verified && (
                    <>
                      <button
                        disabled={busy}
                        className="primary"
                        onClick={() =>
                          act("claims/" + c.id + "/identity", {
                            scenario: "match",
                          })
                        }
                      >
                        Verify synthetic identity
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          act("claims/" + c.id + "/identity", {
                            scenario: "mismatch",
                          })
                        }
                      >
                        Simulate mismatch
                      </button>
                    </>
                  )}
                {role === "claims" && c.state === "submitted" && (
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() => act("claims/" + c.id + "/review")}
                  >
                    Start review
                  </button>
                )}
                {((role === "claims" && c.state === "review") ||
                  (role === "underwriter" && c.state === "appealed")) && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      setActive(c.id);
                      setReason("");
                    }}
                  >
                    Record decision
                  </button>
                )}
                {role === "holder" &&
                  c.state === "rejected" &&
                  !c.appealed_before && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        setActive(c.id);
                        setReason("");
                      }}
                    >
                      Appeal decision
                    </button>
                  )}
                {role === "finance" &&
                  c.state === "approved" &&
                  (!c.payment_state || c.payment_state === "failed") && (
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() => act("claims/" + c.id + "/settlement")}
                    >
                      {c.payment_state === "failed"
                        ? "Retry settlement"
                        : "Create settlement"}
                    </button>
                  )}
                {role === "finance" && c.payment_state === "pending" && (
                  <>
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() =>
                        act("payments/" + c.payment_id + "/simulate", {
                          outcome: "paid",
                        })
                      }
                    >
                      Simulate successful payment
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        act("payments/" + c.payment_id + "/simulate", {
                          outcome: "failed",
                        })
                      }
                    >
                      Simulate failed payment
                    </button>
                  </>
                )}
              </div>
              {active === c.id && (
                <div className="lifecycle-form mt-3">
                  <label>
                    Reason
                    <input
                      value={reason}
                      minLength={3}
                      maxLength={500}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  {role === "holder" ? (
                    <button
                      disabled={busy || reason.trim().length < 3}
                      className="primary"
                      onClick={() =>
                        act("claims/" + c.id + "/appeal", { reason })
                      }
                    >
                      Submit appeal
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={busy || reason.trim().length < 3}
                        className="primary"
                        onClick={() =>
                          act("claims/" + c.id + "/decision", {
                            reason,
                            approve: true,
                          })
                        }
                      >
                        Approve
                      </button>
                      <button
                        disabled={busy || reason.trim().length < 3}
                        onClick={() =>
                          act("claims/" + c.id + "/decision", {
                            reason,
                            approve: false,
                          })
                        }
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </article>
      ))}
      <Pager page={page} count={visible.length} loaded={claims.length} onPage={setPage}/>
    </section>
  );
}

export function NotificationSandbox({ api }: { api: Fetcher }) {
  const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[page,setPage]=useState(0);
  const [items, setItems] = useState<Notification[]>([]),
    [busy, setBusy] = useState(true),
    [message, setMessage] = useState("");
  async function load() {
    setItems(await json(api, "integrations/notifications"));
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(load);
  }, []);
  const visible=items.filter(n=>(filter==="all"||n.state===filter)&&matchRecord(query,n.event,n.channel,n.claim,n.state));
  const offset=Math.min(page,Math.max(0,Math.ceil(visible.length/PAGE_SIZE)-1))*PAGE_SIZE;
  return (
    <section className="lifecycle">
      <div className="flex gap-3 items-center">
        <h2 className="mr-auto">Notification sandbox</h2>
        <button disabled={busy} onClick={() => void run(load)}>
          Refresh
        </button>
      </div>
      <p>Mock email and SMS deliveries. No real messages are sent.</p>
      {message && <p role="alert">{message}</p>}
      <SearchFilter query={query} onQuery={v=>{setQuery(v);setPage(0)}} filter={filter} onFilter={v=>{setFilter(v);setPage(0)}} options={["pending","sent","failed"]} placeholder="Search event or channel"/>
      <article className="mt-3">
        {visible.slice(offset,offset+PAGE_SIZE).map((n) => (
          <div className="indicator flex-wrap items-center" key={n.id}>
            <div>
              <b>
                {n.channel.toUpperCase()} · {n.event}
              </b>
              <p>
                {n.state} · attempts {n.attempts}
              </p>
              <p className="text-xs break-all">{n.claim}</p>
            </div>
            {n.state !== "sent" && (
              <div className="flex gap-2">
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await json(
                        api,
                        "integrations/notifications/" + n.id + "/deliver",
                        post({
                          request_key: crypto.randomUUID(),
                          outcome: "failed",
                        }),
                      );
                      await load();
                    })
                  }
                >
                  Simulate failure
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await json(
                        api,
                        "integrations/notifications/" + n.id + "/deliver",
                        post({
                          request_key: crypto.randomUUID(),
                          outcome: "sent",
                        }),
                      );
                      await load();
                    })
                  }
                >
                  Simulate delivery
                </button>
              </div>
            )}
          </div>
        ))}
        {!visible.length && <p>No notifications yet.</p>}
      </article>
      <Pager page={page} count={visible.length} loaded={items.length} onPage={setPage}/>
    </section>
  );
}
