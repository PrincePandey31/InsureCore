"use client";
import Workspace from "./workspace";
import { useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { z } from "zod";
const catalogue = z.object({
  data: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      coverage: z.array(
        z.object({ limit_amount: z.string(), deductible: z.string() }),
      ),
    }),
  ),
});
const status = z.object({ checks: z.record(z.string(), z.boolean()) });
const money = (n: string) => "₹" + Number(n).toLocaleString("en-IN");
export default function Page() {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Workspace>
        <Dashboard />
      </Workspace>
    </QueryClientProvider>
  );
}
function Dashboard() {
  const health = useQuery({
    queryKey: ["status"],
    refetchInterval: 15000,
    queryFn: async () => status.parse(await (await fetch("/ready")).json()),
  });
  const products = useQuery({
    queryKey: ["products"],
    queryFn: async () =>
      catalogue.parse(await (await fetch("/api/v1/products")).json()),
  });
  const checks = health.isError ? {} : (health.data?.checks ?? {});
  const ready = Object.values(checks).filter(Boolean).length;
  return (
    <>
      <main>
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <small>OPERATIONS &nbsp; / &nbsp; PHASE 04</small>
            <h1>System overview</h1>
          </div>
          <button
            onClick={() => {
              void health.refetch();
              void products.refetch();
            }}
          >
            {health.isFetching || products.isFetching
              ? "Checking…"
              : "↻  Refresh"}
          </button>
        </div>
        <section className="panel">
          <div className="flex items-center justify-between">
            <h2>Service health</h2>
            <span aria-live="polite">
              {health.isError
                ? "API unavailable"
                : health.isPending
                  ? "Checking…"
                  : ready + " of 4 ready"}
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
            {["PostgreSQL", "Redis", "Premium engine", "Claims analytics"].map(
              (name) => (
                <div key={name} className="service">
                  {name}
                  <div
                    className="mt-2 font-semibold"
                    style={{ color: checks[name] ? "#83efc9" : "#ffce91" }}
                  >
                    {checks[name] === undefined
                      ? "— Unknown"
                      : checks[name]
                        ? "● Ready"
                        : "● Unavailable"}
                  </div>
                </div>
              ),
            )}
          </div>
        </section>
        <h2>Product catalogue</h2>
        <p>Standard coverage · Synthetic data in INR</p>
        {products.isError ? (
          <p role="alert">
            Catalogue unavailable. Check the API and database, then refresh.
          </p>
        ) : products.isPending ? (
          <p>Loading…</p>
        ) : !products.data.data.length ? (
          <p>No active products.</p>
        ) : (
          <div className="grid md:grid-cols-3 gap-4 mt-5">
            {products.data.data.map(({ name, code, coverage: [c] }) => (
              <article key={code}>
                <small>{code}</small>
                <h3>{name}</h3>
                {c ? (
                  <>
                    <p>Coverage limit</p>
                    <strong>{money(c.limit_amount)}</strong>
                    <div className="flex justify-between border-t border-slate-200 pt-4 mt-4">
                      <p>Deductible</p>
                      {money(c.deductible)}
                    </div>
                  </>
                ) : (
                  <p>No standard coverage</p>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
