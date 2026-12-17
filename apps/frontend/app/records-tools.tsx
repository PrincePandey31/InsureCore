"use client";
import {Search,ChevronLeft,ChevronRight} from "lucide-react";
export const PAGE_SIZE=8;
export function SearchFilter({query,onQuery,filter,onFilter,options,placeholder="Search records"}:{query:string;onQuery:(s:string)=>void;filter:string;onFilter:(s:string)=>void;options:string[];placeholder?:string}){
 return <div className="record-toolbar"><label className="record-search"><Search size={18}/><span className="sr-only">Search records</span><input aria-label="Search records" placeholder={placeholder} value={query} onChange={e=>onQuery(e.target.value)}/></label><label className="record-filter"><span className="sr-only">Filter by status</span><select aria-label="Filter by status" value={filter} onChange={e=>onFilter(e.target.value)}><option value="all">All statuses</option>{options.map(s=><option value={s} key={s}>{s.charAt(0).toUpperCase()+s.slice(1)}</option>)}</select></label></div>
}
export function Pager({page,count,onPage,loaded}:{page:number;count:number;onPage:(n:number)=>void;loaded:number}){
 const pages=Math.max(1,Math.ceil(count/PAGE_SIZE));const actual=Math.min(page,pages-1)
 return <div className="pager"><p>Showing {count?actual*PAGE_SIZE+1:0}–{Math.min(count,(actual+1)*PAGE_SIZE)} of {count} matching · {loaded} loaded</p><div><button aria-label="Previous page" disabled={actual===0} onClick={()=>onPage(actual-1)}><ChevronLeft size={18}/></button><span>{actual+1} / {pages}</span><button aria-label="Next page" disabled={actual===pages-1} onClick={()=>onPage(actual+1)}><ChevronRight size={18}/></button></div></div>
}
