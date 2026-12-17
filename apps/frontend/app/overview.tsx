"use client";
import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,Clock3,FileCheck2,FileText,Wallet,Users,ShieldCheck,Bell,Inbox} from "lucide-react";
import {primaryAction, type Role,type Section} from "./navigation";
type Fetcher=(path:string,options?:RequestInit)=>Promise<Response>;
type Dashboard={role:Role;metrics:Record<string,string|number>;distribution:Record<string,number>;recent:{id:string;number?:string;product:string;state:string;date:string;amount?:string}[];scope:string};
const currency=(n:string|number)=>Number(n).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2});
const labels:Record<string,{label:string;icon:typeof Activity;section:Section}>={
 active:{label:"Active policies",icon:ShieldCheck,section:"policies"},renewing:{label:"Renewals in 30 days",icon:Clock3,section:"policies"},quote_pending:{label:"Quotes awaiting review",icon:Clock3,section:"quotes"},claims_open:{label:"Open claims",icon:FileText,section:"claims"},customers:{label:"Assigned customers",icon:Users,section:"quotes"},quote_approved:{label:"Ready to issue",icon:FileCheck2,section:"quotes"},endorsements_pending:{label:"Pending endorsements",icon:FileText,section:"endorsements"},appeals:{label:"Appeals awaiting decision",icon:Inbox,section:"claims"},claim_submitted:{label:"New claims",icon:Inbox,section:"claims"},claim_review:{label:"In review",icon:FileText,section:"claims"},claim_settled:{label:"Settled claims",icon:FileCheck2,section:"claims"},settlement_ready:{label:"Ready for settlement",icon:Wallet,section:"claims"},pending_payments:{label:"Pending payments",icon:Clock3,section:"claims"},failed_payments:{label:"Failed payments",icon:Activity,section:"claims"},paid_amount:{label:"Simulated paid amount",icon:Wallet,section:"claims"},accounts:{label:"Enabled accounts",icon:Users,section:"audit"},notifications_pending:{label:"Pending notifications",icon:Bell,section:"notifications"}
};
const headings:Record<Role,{title:string;description:string;distribution:string;recent:string;target:Section}>={
 holder:{title:"Your insurance at a glance",description:"Manage your coverage, quotes and claims in one place.",distribution:"Your claims by status",recent:"Your policies",target:"policies"},
 agent:{title:"Agent workspace",description:"Create customer quotes and monitor your assigned portfolio.",distribution:"Quote pipeline",recent:"Recent quotes",target:"quotes"},
 underwriter:{title:"Underwriting workspace",description:"Review new quotes, endorsements and independent appeals.",distribution:"Quote pipeline",recent:"Recent quotes",target:"quotes"},
 claims:{title:"Claims operations",description:"Review evidence and track the assigned claim queue.",distribution:"Claims by status",recent:"Recent claims",target:"claims"},
 finance:{title:"Settlement operations",description:"Monitor approved claims and simulated payment outcomes.",distribution:"Payments by status",recent:"Recent claims",target:"claims"},
 admin:{title:"Operations overview",description:"Monitor insurance activity, service health and sandbox notifications.",distribution:"Claims across the platform",recent:"Administrative tools",target:"analytics"}
};
const fmt=(s:string)=>s.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
const stateColors:Record<string,string>={issued:"#148779",approved:"#29976e",settled:"#148779",paid:"#148779",pending:"#c69238",submitted:"#4878ba",review:"#a173cf",appealed:"#af8839",rejected:"#d26f68",failed:"#d26f68"};
export function Overview({role,api,onNavigate,allowed,revision}:{role:Role;api:Fetcher;onNavigate:(s:Section)=>void;allowed:(s:Section)=>boolean;revision:number}) {
 const [data,setData]=useState<Dashboard|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(true);
 async function load(){setBusy(true);setError("");try{const r=await api("dashboard");if(!r.ok)throw Error("Dashboard unavailable");setData(await r.json())}catch{setData(null);setError("Unable to load dashboard. Check the API and retry.")}finally{setBusy(false)}}
 useEffect(()=>{void load()},[revision]);
 const h=headings[role],action=primaryAction[role],total=Object.values(data?.distribution??{}).reduce((a,b)=>a+b,0);
 return <section className="overview">
  <div className="dashboard-intro"><div><h1>{h.title}</h1><p>{h.description}</p></div><button className="primary" onClick={()=>onNavigate(action.section)}>{action.label}<ArrowUpRight size={17}/></button></div>
  {error&&<div className="error-box" role="alert">{error}<button onClick={()=>void load()}>Retry</button></div>}
  <div className="section-caption"><span>{role==="admin"?"Platform-wide metrics":"Your accessible records"}</span><button className="text-button" disabled={busy} onClick={()=>void load()}>{busy?"Refreshing…":"Refresh data"}</button></div>
  <div className="dashboard-kpis">
  {Object.entries(data?.metrics??{}).map(([key,value])=>{const m=labels[key];if(!m)return null;const Icon=m.icon;const section=role==="admin"&&m.section==="claims"?"analytics":m.section;
    if(role==="admin"&&(key==="accounts"||key==="active"))return <div key={key} className="metric-card"><div className="metric-heading"><span>{m.label}</span><Icon size={19}/></div><strong>{Number(value).toLocaleString("en-IN")}</strong></div>;
    return <button className="metric-card" key={key} onClick={()=>onNavigate(section)} disabled={!allowed(section)}><div className="metric-heading"><span>{m.label}</span><Icon size={19}/></div><strong>{key==="paid_amount"?currency(value):Number(value).toLocaleString("en-IN")}</strong><span className="metric-link">View details <ArrowUpRight size={14}/></span></button>})}
  {busy&&!data&&[1,2,3,4].map(i=><div className="metric-card placeholder" key={i} aria-label="Loading metric"/>)}
  </div>
  <div className="dashboard-panels">
   <article className="distribution-card"><div className="section-heading"><div><h2>{h.distribution}</h2><p>Current records</p></div><span className="count-pill">{total} total</span></div>
   {total>0?<><div className="stack" role="img" aria-label={Object.entries(data?.distribution??{}).map(([s,n])=>fmt(s)+" "+n).join(", ")}>{Object.entries(data?.distribution??{}).map(([s,n])=><span key={s} style={{flex:n,background:stateColors[s]??"#7990a2"}}/>)}</div><div className="state-rows">{Object.entries(data?.distribution??{}).map(([s,n])=><div className="state-row" key={s}><span><i style={{background:stateColors[s]??"#7990a2"}}/>{fmt(s)}</span><strong>{n}</strong><small>{Math.round(n/total*100)}%</small></div>)}</div></>:<div className="empty">No records in this portfolio yet.</div>}
   </article>
   <article className="recent-card"><div className="section-heading"><h2>{h.recent}</h2><button className="text-button" onClick={()=>onNavigate(h.target)}>View all <ArrowUpRight size={15}/></button></div>
   {role==="admin"?<div className="admin-links">{[["analytics","Claims reporting","View volumes, processing time and risk indicators"],["notifications","Notification outbox","Review mock email and SMS delivery"],["audit","Audit history","Inspect traceable changes"],["system","Service health","Check backend dependencies"]].map(([id,name,desc])=><button key={id} onClick={()=>onNavigate(id as Section)}><div><b>{name}</b><p>{desc}</p></div><ArrowUpRight size={18}/></button>)}</div>:
   <div className="recent-rows">{(data?.recent??[]).map(row=><div className="recent-row" key={row.id}><div className="record-icon"><FileText size={18}/></div><div className="record-summary"><b title={row.number??row.id}>{row.number??row.product+" quote"}</b><p>{row.product} · {row.date}{row.amount?" · "+currency(row.amount):""}</p></div><span className={"status-chip "+row.state}>{fmt(row.state)}</span></div>)}{!data?.recent.length&&<div className="empty">No recent records.</div>}</div>}
   </article>
  </div>
 </section>
}
