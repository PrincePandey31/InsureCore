BEGIN;
CREATE TABLE quotes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 holder uuid NOT NULL REFERENCES accounts,
 agent uuid NOT NULL REFERENCES accounts,
 underwriter uuid NOT NULL REFERENCES accounts,
 product text NOT NULL, coverage_code text NOT NULL,
 starts date NOT NULL, ends date NOT NULL CHECK(ends>=starts),
 limit_amount numeric(14,2) NOT NULL CHECK(limit_amount>0 AND limit_amount<'Infinity'),
 deductible numeric(14,2) NOT NULL CHECK(deductible>=0 AND deductible<limit_amount),
 premium numeric(14,2) NOT NULL CHECK(premium>0 AND premium<'Infinity'),
 rule_version text NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','issued')),
 reason text, renewal_of uuid REFERENCES policies,
 policy uuid UNIQUE REFERENCES policies,
 requester uuid NOT NULL REFERENCES accounts,
 request_key uuid NOT NULL, UNIQUE(requester,request_key),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((state='issued')=(policy IS NOT NULL)),
 FOREIGN KEY(product,coverage_code) REFERENCES coverage
);
CREATE INDEX quote_holder ON quotes(holder,created_at DESC);
CREATE INDEX quote_review ON quotes(underwriter,state,created_at);
CREATE UNIQUE INDEX renewal_once ON quotes(renewal_of) WHERE renewal_of IS NOT NULL AND state IN ('pending','approved','issued');
CREATE TABLE policy_terms (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 policy uuid NOT NULL, product text NOT NULL, coverage_code text NOT NULL,
 effective date NOT NULL,
 limit_amount numeric(14,2) NOT NULL CHECK(limit_amount>0 AND limit_amount<'Infinity'),
 deductible numeric(14,2) NOT NULL CHECK(deductible>=0 AND deductible<limit_amount),
 UNIQUE(policy,effective),
 FOREIGN KEY(policy,product) REFERENCES policies(id,product),
 FOREIGN KEY(product,coverage_code) REFERENCES coverage
);
CREATE TABLE endorsements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), policy uuid NOT NULL REFERENCES policies,
 requester uuid NOT NULL REFERENCES accounts, request_key uuid NOT NULL,
 effective date NOT NULL, deductible numeric(14,2) NOT NULL CHECK(deductible>=0 AND deductible<'Infinity'),
 reason text NOT NULL CHECK(length(trim(reason))>0),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected')),
 decision_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(requester,request_key)
);
CREATE UNIQUE INDEX endorsement_pending ON endorsements(policy) WHERE state='pending';
CREATE INDEX endorsement_policy ON endorsements(policy,created_at);
CREATE TRIGGER terms_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON policy_terms
FOR EACH STATEMENT EXECUTE FUNCTION prevent_change();
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['quotes','policy_terms','endorsements'] LOOP
 EXECUTE format('CREATE TRIGGER changes AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION record_change()',t);
 EXECUTE format('CREATE TRIGGER no_truncate BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION prevent_change()',t);
 END LOOP;
END $$;
INSERT INTO policy_terms(policy,product,coverage_code,effective,limit_amount,deductible)
 SELECT p.id,p.product,c.code,p.starts,c.limit_amount,c.deductible FROM policies p JOIN coverage c ON c.product=p.product AND c.code='STANDARD';
COMMIT;
