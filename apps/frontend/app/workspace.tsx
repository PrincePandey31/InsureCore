"use client";
import { useState, useEffect, type ReactNode } from "react";
import Lifecycle from "./lifecycle";
import { ClaimsAnalytics } from "./insights";
import { ClaimsWorkspace, NotificationSandbox } from "./claims-workspace";
type User = { role: string; email: string };
type Row = {
  number: string;
  product: string;
  status: string;
  document: string | null;
  reviewed: string | null;
};
type Audit = {
  id: string;
  action: string;
  entity: string;
  actor: string;
  occurred_at: string;
};
const names: Record<string, string> = {
  holder: "Policyholder",
  agent: "Insurance agent",
  underwriter: "Underwriter",
  claims: "Claims officer",
  finance: "Finance officer",
  admin: "Administrator",
};
const post = (body?: unknown) => ({
  method: "POST",
  headers: { "X-InsureCore": "1", "Content-Type": "application/json" },
  body: JSON.stringify(body ?? {}),
});
let renewing: Promise<Response> | undefined;
async function api(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<Response> {
  const r = await fetch("/api/v1/" + path, { ...options, cache: "no-store" });
  if (r.status === 401 && retry) {
    renewing ??= api("auth/refresh", post(), false).finally(() => {
      renewing = undefined;
    });
    if ((await renewing).ok) return api(path, options, false);
  }
  return r;
}
export default function Workspace({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  function reset() {
    setUser(null);
    setRows([]);
    setAudit([]);
    setNotice("");
  }
  async function load() {
    const me = await api("me");
    if (me.status === 401) {
      reset();
      return;
    }
    if (!me.ok) throw Error();
    const u = await me.json();
    const records = await api(u.role === "admin" ? "audit" : "records");
    if (!records.ok) throw Error();
    if (u.role === "admin") setAudit(await records.json());
    else setRows(await records.json());
    setUser(u);
  }
  async function perform(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch {
      setMessage("Request failed. Check the API and try again.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void perform(load);
  }, []);
  if (!user)
    return (
      <main className="entry">
        <section>
          <div className="flex gap-3 items-center text-xl">
            <b className="logo">✓</b>
            <strong>InsureCore</strong>
          </div>
          <h1>
            Policy &amp; claims
            <br />
            workspace
          </h1>
          <p>
            Access assigned policies, review evidence and track changes in the
            insurance sandbox.
          </p>
        </section>
        <article>
          <small>DEMO ENVIRONMENT</small>
          <h2 className="mt-3">Sign in</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body = Object.fromEntries(new FormData(e.currentTarget));
              void perform(async () => {
                const r = await api("auth/login", post(body), false);
                if (!r.ok) {
                  setMessage(
                    r.status === 429
                      ? "Too many attempts. Wait one minute."
                      : r.status === 401
                        ? "Invalid email or password."
                        : "Sign-in unavailable. Check the server.",
                  );
                  return;
                }
                await load();
              });
            }}
          >
            <label>
              Email address
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
                placeholder="holder@insurecore.example"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
            <button className="primary w-full" disabled={busy}>
              {busy ? "Checking session…" : "Sign in"}
            </button>
            {message && <p role="alert">{message}</p>}
          </form>
          <p className="mt-4">Use your locally generated demo credentials.</p>
        </article>
      </main>
    );
  return (
    <>
      <header>
        <div className="flex items-center gap-3">
          <strong>InsureCore</strong>
          <button
            disabled={busy}
            className="ml-auto text-sm"
            onClick={() =>
              void perform(async () => {
                if (!(await api("auth/logout", post(), false)).ok)
                  throw Error();
                reset();
              })
            }
          >
            Sign out
          </button>
        </div>
      </header>
      <main>
        <small>{names[user.role].toUpperCase()}</small>
        <h1>
          {user.role === "admin"
            ? "Activity log"
            : user.role === "holder"
              ? "My policies"
              : "Assigned policies"}
        </h1>
        <p>{user.email}</p>
        {message && <p role="alert">{message}</p>}
        {notice && (
          <section className="panel" role="status">
            {notice}
          </section>
        )}
        {user.role !== "admin" && (
          <Lifecycle
            key={user.email}
            role={user.role}
            api={api}
            onChange={load}
          />
        )}
        {["holder", "claims", "underwriter", "finance"].includes(user.role) && (
          <ClaimsWorkspace
            key={user.email}
            role={user.role}
            api={api}
            onChange={load}
          />
        )}
        {user.role === "admin" && (
          <NotificationSandbox key={user.email} api={api} />
        )}
        {["admin", "claims"].includes(user.role) && (
          <ClaimsAnalytics key={user.email} api={api} />
        )}
        {rows.some((row) => row.document) && (
          <h2 className="mt-8">Claim evidence</h2>
        )}
        {rows
          .filter((row) => row.document)
          .map((row) => (
            <article
              key={row.number + row.document}
              className="mt-5 flex items-center flex-wrap gap-4"
            >
              <div className="mr-auto">
                <small>
                  {row.product} · {row.status}
                </small>
                <h2>{row.number}</h2>
              </div>
              {row.document && (
                <>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void perform(async () => {
                        const r = await api("documents/" + row.document);
                        if (r.status === 401) {
                          reset();
                          return;
                        }
                        if (!r.ok) throw Error();
                        setNotice(await r.text());
                      })
                    }
                  >
                    View evidence
                  </button>
                  {row.reviewed ? (
                    <span className="tag">REVIEWED</span>
                  ) : (
                    user.role === "claims" && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          void perform(async () => {
                            const r = await api(
                              "documents/" + row.document,
                              post(),
                            );
                            if (r.status === 401) {
                              reset();
                              return;
                            }
                            if (!r.ok) throw Error();
                            await load();
                          })
                        }
                      >
                        Mark reviewed
                      </button>
                    )
                  )}
                </>
              )}
            </article>
          ))}
        {user.role === "admin" && (
          <article className="mt-6">
            {audit.map((a) => (
              <div
                className="py-3 border-b border-slate-200 break-all"
                key={a.id}
              >
                <b>
                  {a.action} · {a.entity}
                </b>
                <p>
                  {new Date(a.occurred_at).toLocaleString()} · {a.actor}
                </p>
              </div>
            ))}
          </article>
        )}
      </main>
      {user.role === "admin" && children}
    </>
  );
}
