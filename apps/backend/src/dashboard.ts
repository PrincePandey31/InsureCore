import express from "express";
import type { Pool } from "pg";

const roles=["holder","agent","underwriter","claims","finance","admin"];
export function dashboard(db:Pool){
 const r=express.Router();
 r.get("/dashboard",async(_,res)=>{
  const {id,role}=res.locals.user;
  if(!roles.includes(role)){res.status(403).json({error:"Access denied"});return}
  // One snapshot, with scope enforced before aggregating.
  const result=(await db.query(`
  WITH scoped_policies AS (
    SELECT p.* FROM policies p WHERE $2='admin' OR ($2='holder' AND p.holder=$1)
      OR ($2 IN ('agent','underwriter','claims','finance') AND EXISTS(SELECT 1 FROM assignments a WHERE a.policy=p.id AND a.staff=$1))
  ), scoped_quotes AS (
    SELECT q.* FROM quotes q WHERE $2='admin' OR ($2='holder' AND q.holder=$1) OR ($2='agent' AND q.agent=$1) OR ($2='underwriter' AND q.underwriter=$1)
  ), scoped_endorsements AS (
    SELECT e.* FROM endorsements e JOIN scoped_policies p ON p.id=e.policy WHERE $2 IN ('admin','holder','agent','underwriter')
  ), scoped_claims AS (
    SELECT c.*,p.number,w.claim AS managed,w.reviewer,w.appeal_reviewer,w.approved_amount FROM claims c JOIN scoped_policies p ON p.id=c.policy
    LEFT JOIN claim_workflows w ON w.claim=c.id WHERE $2 IN ('admin','holder','claims','finance','underwriter')
  ), scoped_payments AS (
    SELECT pay.* FROM payments pay JOIN scoped_claims c ON c.id=pay.claim WHERE $2 IN ('admin','holder','finance')
  )
  SELECT jsonb_build_object(
    'policies',(SELECT count(*)::int FROM scoped_policies),
    'active',(SELECT count(*)::int FROM scoped_policies WHERE status='issued' AND current_date BETWEEN starts AND ends),
    'renewing',(SELECT count(*)::int FROM scoped_policies WHERE status='issued' AND ends BETWEEN current_date AND current_date+30),
    'customers',(SELECT count(DISTINCT holder)::int FROM scoped_policies),
    'quote_pending',(SELECT count(*)::int FROM scoped_quotes WHERE state='pending'),
    'quote_approved',(SELECT count(*)::int FROM scoped_quotes WHERE state='approved'),
    'quote_issued',(SELECT count(*)::int FROM scoped_quotes WHERE state='issued'),
    'endorsements_pending',(SELECT count(*)::int FROM scoped_endorsements WHERE state='pending'),
    'claims_open',(SELECT count(*)::int FROM scoped_claims WHERE state IN ('submitted','review','appealed')),
    'claim_review',(SELECT count(*)::int FROM scoped_claims WHERE managed IS NOT NULL AND reviewer=$1 AND state='review'),
    'claim_submitted',(SELECT count(*)::int FROM scoped_claims WHERE managed IS NOT NULL AND reviewer=$1 AND state='submitted'),
    'appeals',(SELECT count(*)::int FROM scoped_claims WHERE managed IS NOT NULL AND appeal_reviewer=$1 AND state='appealed'),
    'claim_settled',(SELECT count(*)::int FROM scoped_claims WHERE state='settled'),
    'settlement_ready',(SELECT count(*)::int FROM scoped_claims c WHERE c.managed IS NOT NULL AND c.state='approved' AND NOT EXISTS(SELECT 1 FROM scoped_payments WHERE claim=c.id AND state IN ('paid','pending'))),
    'pending_payments',(SELECT count(*)::int FROM scoped_payments WHERE state='pending'),
    'failed_payments',(SELECT count(*)::int FROM scoped_payments WHERE state='failed'),
    'paid_payments',(SELECT count(*)::int FROM scoped_payments WHERE state='paid'),
    'paid_amount',(SELECT coalesce(sum(amount),0)::text FROM scoped_payments WHERE state='paid'),
    'accounts',(SELECT count(*)::int FROM accounts WHERE enabled AND $2='admin'),
    'notifications_pending',(SELECT count(*)::int FROM notification_outbox WHERE $2='admin' AND state IN ('pending','failed'))
  ) AS metrics,
  (SELECT coalesce(jsonb_object_agg(state,n),'{}') FROM (SELECT state,count(*)::int AS n FROM scoped_quotes GROUP BY state) s) AS quote_states,
  (SELECT coalesce(jsonb_object_agg(state,n),'{}') FROM (SELECT state,count(*)::int AS n FROM scoped_claims GROUP BY state) s) AS claim_states,
  (SELECT coalesce(jsonb_object_agg(state,n),'{}') FROM (SELECT state,count(*)::int AS n FROM scoped_payments GROUP BY state) s) AS payment_states,
  (SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]') FROM (SELECT id,number,product,status AS state,ends::text AS date FROM scoped_policies WHERE $2<>'admin' ORDER BY ends,number LIMIT 5) s) AS recent_policies,
  (SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]') FROM (SELECT id,product,state,starts::text AS date,premium::text AS amount FROM scoped_quotes WHERE $2<>'admin' ORDER BY created_at DESC,id LIMIT 5) s) AS recent_quotes,
  (SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]') FROM (SELECT id,number,product,state,loss_date::text AS date,amount::text AS amount FROM scoped_claims WHERE $2<>'admin' AND ($2<>'underwriter' OR (state='appealed' AND appeal_reviewer=$1)) ORDER BY created_at DESC,id LIMIT 5) s) AS recent_claims
  `,[id,role])).rows[0];
  const metrics:Record<string,string[]>={
   holder:["active","renewing","quote_pending","claims_open"],agent:["customers","active","quote_pending","quote_approved"],
   underwriter:["quote_pending","endorsements_pending","appeals","active"],claims:["claim_submitted","claim_review","claims_open","claim_settled"],
   finance:["settlement_ready","pending_payments","failed_payments","paid_amount"],admin:["accounts","active","claims_open","notifications_pending"]
  };
  const distribution=["agent","underwriter"].includes(role)?result.quote_states:role==="finance"?result.payment_states:result.claim_states;
  const recent=role==="agent"||role==="underwriter"?result.recent_quotes:role==="claims"||role==="finance"?result.recent_claims:role==="holder"?result.recent_policies:[];
  res.json({role,metrics:Object.fromEntries(metrics[role].map(k=>[k,result.metrics[k]])),distribution,recent,scope:role==="admin"?"all":"assigned"});
 });
 return r;
}
