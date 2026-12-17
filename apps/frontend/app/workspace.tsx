"use client";
import {useState,useEffect,useCallback,type ReactNode,type FormEvent} from "react";
import {Activity,ArrowRight,Bell,ChartNoAxesCombined,ChevronDown,ClipboardList,FileCheck2,FileText,FolderLock,House,LogOut,Menu,Search,ShieldCheck,Wallet,X,Eye,EyeOff} from "lucide-react";
import Lifecycle from "./lifecycle";
import {ClaimsAnalytics} from "./insights";
import {ClaimsWorkspace,NotificationSandbox} from "./claims-workspace";
import {Overview} from "./overview";
import {navigation,roleNames,canVisit,visibleRoles,matchRecord,type Role,type Section} from "./navigation";
import {Pager,PAGE_SIZE} from "./records-tools";

type User={role:Role;email:string};
type Row={number:string;product:string;status:string;document:string|null;reviewed:string|null};
type Audit={id:string;action:string;entity:string;actor:string;occurred_at:string};
type Fetcher=(path:string,options?:RequestInit)=>Promise<Response>;
const icons={overview:House,policies:ShieldCheck,quotes:FileText,endorsements:FileCheck2,claims:ClipboardList,analytics:ChartNoAxesCombined,archive:FolderLock,notifications:Bell,audit:ClipboardList,system:Activity};
const post=(body?:unknown):RequestInit=>({method:"POST",headers:{"X-InsureCore":"1","Content-Type":"application/json"},body:JSON.stringify(body??{})});
let renewing:Promise<Response>|undefined;
async function request(path:string,options:RequestInit={},retry=true):Promise<Response>{
 const r=await fetch("/api/v1/"+path,{...options,cache:"no-store"});
 if(r.status===401&&retry){
   renewing??=request("auth/refresh",post(),false).finally(()=>{renewing=undefined});
   if((await renewing).ok)return request(path,options,false);
 }
 return r;
}

function Brand(){return <div className="brand"><span className="brand-icon"><ShieldCheck size={25} strokeWidth={2.3}/></span><b>InsureCore</b></div>}
function SignIn({onLogin,busy,message}:{onLogin:(body:unknown)=>void;busy:boolean;message:string}){
 const [show,setShow]=useState(false)
 return <main className="signin-page">
  <aside className="signin-aside"><Brand/><div className="signin-copy"><span className="signin-rule"/><h1>Insurance operations, simplified.</h1><p>Manage coverage, underwriting, claims and settlements from one secure workspace.</p></div><div className="signin-foot"><ShieldCheck size={20}/> Synthetic assessment environment</div></aside>
  <section className="signin-main"><div className="signin-form"><div className="mobile-brand"><Brand/></div><h1>Welcome back</h1><p>Sign in to your InsureCore workspace.</p>
   <form onSubmit={e=>{e.preventDefault();onLogin(Object.fromEntries(new FormData(e.currentTarget)))}}>
    <label>Email address<input type="email" name="email" autoComplete="username" placeholder="holder@insurecore.example" required/></label>
    <label>Password<div className="password-input"><input type={show?"text":"password"} name="password" autoComplete="current-password" placeholder="Enter your password" required maxLength={128}/><button type="button" aria-label={show?"Hide password":"Show password"} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></label>
    {message&&<p role="alert" className="login-error">{message}</p>}
    <button type="submit" className="primary signin-submit" disabled={busy}>{busy?"Signing in…":"Sign in"}<ArrowRight size={18}/></button>
   </form><div className="signin-hint"><ShieldCheck size={19}/><p>Use your locally generated demo email and password. Never enter real insurance or payment details.</p></div>
  </div></section>
 </main>
}

function Archive({role,api}:{role:Role;api:Fetcher}){
 const [rows,setRows]=useState<Row[]>([]),[notice,setNotice]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(true);
 async function load(){const r=await api("records");if(!r.ok)throw Error("Archive unavailable");setRows((await r.json() as Row[]).filter(r=>r.document))}
 async function run(fn:()=>Promise<void>){setBusy(true);setMessage("");try{await fn()}catch(e){setMessage(e instanceof Error?e.message:"Request failed")}finally{setBusy(false)}}
 useEffect(()=>{void run(load)},[])
 return <section className="lifecycle"><p>Historical synthetic evidence from the earlier assessment phases.</p>{message&&<p role="alert">{message}</p>}{notice&&<div className="estimate" role="status">{notice}</div>}
 {rows.map(row=><article key={row.document} className="record-card flex flex-wrap items-center gap-3"><div className="mr-auto"><span className="status-chip issued">{row.product}</span><h3>{row.number}</h3></div><button disabled={busy} onClick={()=>void run(async()=>{const r=await api("documents/"+row.document);if(!r.ok)throw Error("Evidence unavailable");setNotice(await r.text())})}>View evidence</button>{row.reviewed?<span className="status-chip approved">Reviewed</span>:role==="claims"&&<button className="primary" disabled={busy} onClick={()=>void run(async()=>{const r=await api("documents/"+row.document,post());if(!r.ok)throw Error("Review failed");await load()})}>Mark reviewed</button>}</article>)}
 {!rows.length&&!busy&&<p className="empty">No archived evidence.</p>}</section>
}
function AuditView({api}:{api:Fetcher}){
 const [rows,setRows]=useState<Audit[]>([]),[query,setQuery]=useState(""),[page,setPage]=useState(0),[busy,setBusy]=useState(true),[message,setMessage]=useState("");
 async function load(){setBusy(true);setMessage("");try{const r=await api("audit");if(!r.ok)throw Error();setRows(await r.json())}catch{setMessage("Unable to load audit history.")}finally{setBusy(false)}}
 useEffect(()=>{void load()},[])
 const visible=rows.filter(a=>matchRecord(query,a.action,a.entity,a.actor,a.id)),offset=Math.min(page,Math.max(0,Math.ceil(visible.length/PAGE_SIZE)-1))*PAGE_SIZE;
 return <section className="lifecycle"><div className="section-heading"><p>Latest 20 recorded changes and access events.</p><button disabled={busy} onClick={()=>void load()}>Refresh</button></div>
 <div className="record-toolbar"><label className="record-search"><Search size={18}/><input aria-label="Search audit history" placeholder="Search action, entity or actor" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label></div>
 {message&&<p role="alert">{message}</p>}
 <article className="data-table-wrap"><table className="data-table"><thead><tr><th>Action</th><th>Entity</th><th>Actor</th><th>Recorded at</th></tr></thead><tbody>{visible.slice(offset,offset+PAGE_SIZE).map(a=><tr key={a.id}><td><span className="status-chip neutral">{a.action}</span></td><td>{a.entity}</td><td className="mono" title={a.actor}>{a.actor}</td><td>{new Date(a.occurred_at).toLocaleString("en-IN")}</td></tr>)}</tbody></table>{!visible.length&&<p className="empty">No matching events.</p>}</article><Pager page={page} count={visible.length} loaded={rows.length} onPage={setPage}/></section>
}

export default function Workspace({children}:{children:ReactNode}){
 const [user,setUser]=useState<User|null>(null),[checking,setChecking]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[section,setSection]=useState<Section>("overview"),[mobile,setMobile]=useState(false),[revision,setRevision]=useState(0);
 const reset=useCallback(()=>{setUser(null);setSection("overview");setMobile(false);setChecking(false);if(window.location.hash)window.history.replaceState(null,"",window.location.pathname)},[]);
 const api=useCallback(async(path:string,options?:RequestInit)=>{
  const r=await request(path,options);
  if(r.status===401){reset();setMessage("Your session ended. Sign in again.")}
  return r;
 },[reset]);
 async function loadUser(preserveSection=false){
  const r=await request("me");
  if(r.status===401){reset();return}
  if(!r.ok)throw Error("Sign-in unavailable. Check the server.");
  const value=await r.json();
  if(!visibleRoles(value.role))throw Error("Unsupported role");
  setUser(value);
  const hash=window.location.hash.slice(1) as Section;
  setSection(preserveSection&&canVisit(value.role,hash)?hash:"overview");
  if(!preserveSection)window.history.replaceState(null,"",window.location.pathname+"#overview");
 }
 useEffect(()=>{void (async()=>{try{await loadUser(true)}catch{setMessage("Unable to connect to InsureCore. Check the server.")}finally{setChecking(false)}})()},[])
 useEffect(()=>{
  if(!user)return;
  function sync(){const s=window.location.hash.slice(1) as Section;setSection(canVisit(user!.role,s)?s:"overview");setMobile(false)}
  window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync)
 },[user]);
 function navigate(s:Section){if(!user||!canVisit(user.role,s))return;setSection(s);setMobile(false);window.location.hash=s;window.scrollTo(0,0)}
 async function login(body:unknown){setBusy(true);setMessage("");try{
  const r=await request("auth/login",post(body),false)
  if(!r.ok){setMessage(r.status===429?"Too many attempts. Wait one minute.":r.status===401?"Invalid email or password.":"Sign-in unavailable. Check the server.");return}
  await loadUser();
 }catch{setMessage("Unable to connect to InsureCore. Try again.")}finally{setBusy(false)}}
 async function logout(){setBusy(true);setMessage("");try{const r=await request("auth/logout",post(),false);if(!r.ok)throw Error();reset()}catch{setMessage("Sign-out failed. Retry when the API is available.")}finally{setBusy(false)}}
 const onChange=useCallback(async()=>{setRevision(n=>n+1)},[]);
 if(checking)return <div className="session-loading" aria-live="polite"><Brand/><p>Checking your session…</p></div>
 if(!user)return <SignIn onLogin={body=>void login(body)} busy={busy} message={message}/>
 const current=navigation[user.role].find(n=>n.id===section)??navigation[user.role][0];
 return <div className="app-shell">
  <a href="#workspace-content" className="skip-link" onClick={e=>{e.preventDefault();document.getElementById("workspace-content")?.focus()}}>Skip to content</a>
  {mobile&&<button aria-label="Close navigation" className="nav-scrim" onClick={()=>setMobile(false)}/>}
  <aside className={"app-sidebar "+(mobile?"mobile-open":"")}><div className="sidebar-brand"><Brand/><button className="mobile-close" aria-label="Close menu" onClick={()=>setMobile(false)}><X size={22}/></button></div><div className="sidebar-role"><span className="role-dot"/>{roleNames[user.role]}</div>
   <nav aria-label="Workspace navigation">{navigation[user.role].map(n=>{const Icon=icons[n.id];return <button key={n.id} aria-current={section===n.id?"page":undefined} onClick={()=>navigate(n.id)} className={section===n.id?"nav-active":""}><Icon size={19}/><span>{n.label}</span></button>})}</nav>
   <div className="sidebar-bottom"><div className="sidebar-environment"><ShieldCheck size={18}/><div><b>Sandbox</b><small>Synthetic data</small></div></div><button className="sidebar-logout" onClick={()=>void logout()} disabled={busy}><LogOut size={18}/>Sign out</button></div>
  </aside>
  <div className="app-main">
    <header className="topbar"><div className="topbar-inner"><button className="menu-toggle" aria-label="Open navigation" aria-expanded={mobile} onClick={()=>setMobile(!mobile)}><Menu size={22}/></button><div className="breadcrumb">Workspace <span>/</span> <b>{current.label}</b></div><div className="account"><div className="avatar">{roleNames[user.role].slice(0,1)}</div><div><b>{roleNames[user.role]}</b><small>{user.email}</small></div></div></div></header>
    <main id="workspace-content" className="workspace-content" tabIndex={-1}>
     {message&&<p role="alert" className="error-box">{message}</p>}
     {section==="overview"?<Overview role={user.role} api={api} onNavigate={navigate} allowed={s=>canVisit(user.role,s)} revision={revision}/>:
      <><div className="page-heading"><h1>{current.label}</h1><p>{roleNames[user.role]} workspace</p></div>
      {["policies","quotes","endorsements"].includes(section)&&<Lifecycle key={user.email+section} role={user.role} api={api} onChange={onChange} section={section as "policies"|"quotes"|"endorsements"}/>}
      {section==="claims"&&<ClaimsWorkspace key={user.email+section} role={user.role} api={api} onChange={onChange}/>}
      {section==="analytics"&&<ClaimsAnalytics key={user.email+section} api={api}/>}
      {section==="archive"&&<Archive key={user.email+section} role={user.role} api={api}/>}
      {section==="notifications"&&<NotificationSandbox key={user.email+section} api={api}/>}
      {section==="audit"&&<AuditView key={user.email+section} api={api}/>}
      {section==="system"&&user.role==="admin"&&children}
      </>}
    </main>
  </div>
 </div>
}
