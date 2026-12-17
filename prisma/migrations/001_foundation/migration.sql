BEGIN;
CREATE TABLE parties (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 display_name text NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 100)
);
CREATE TABLE products (
 code text PRIMARY KEY, name text UNIQUE NOT NULL,
 active boolean NOT NULL DEFAULT true
);
CREATE TABLE coverage (
 product text REFERENCES products, code text,
 limit_amount numeric(14,2) NOT NULL CHECK(limit_amount>0 AND limit_amount<'Infinity'),
 deductible numeric(14,2) NOT NULL CHECK(deductible>=0 AND deductible<limit_amount),
 PRIMARY KEY(product,code)
);
CREATE TABLE policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number text NOT NULL UNIQUE,
 holder uuid NOT NULL REFERENCES parties, product text NOT NULL REFERENCES products,
 starts date NOT NULL, ends date NOT NULL CHECK(ends>=starts),
 status text NOT NULL CHECK(status IN ('issued','cancelled','expired')),
 UNIQUE(id,product)
);
CREATE INDEX holder_dates ON policies(holder,ends);
CREATE TABLE insured (
 policy uuid REFERENCES policies, party uuid REFERENCES parties, PRIMARY KEY(policy,party)
);
CREATE TABLE premiums (
 policy uuid REFERENCES policies, revision int CHECK(revision>0),
 amount numeric(14,2) NOT NULL CHECK(amount>0 AND amount<'Infinity'),
 rule_version text NOT NULL CHECK(trim(rule_version)<>''),
 PRIMARY KEY(policy,revision)
);
CREATE TABLE claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), policy uuid NOT NULL, party uuid NOT NULL,
 product text NOT NULL, coverage_code text NOT NULL, loss_date date NOT NULL,
 amount numeric(14,2) NOT NULL CHECK(amount>0 AND amount<'Infinity'),
 state text NOT NULL DEFAULT 'submitted' CHECK(state IN ('submitted','review','approved','rejected','appealed','settled')),
 request_key text NOT NULL UNIQUE CHECK(trim(request_key)<>''),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(policy,party) REFERENCES insured,
 FOREIGN KEY(policy,product) REFERENCES policies(id,product),
 FOREIGN KEY(product,coverage_code) REFERENCES coverage
);
CREATE INDEX claims_queue ON claims(state,created_at);
CREATE INDEX policy_claims ON claims(policy,loss_date);
CREATE TABLE documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim uuid NOT NULL REFERENCES claims,
 object_key text UNIQUE NOT NULL, sha256 text NOT NULL CHECK(sha256~'^[0-9a-f]{64}$'),
 UNIQUE(claim,sha256)
);
CREATE TABLE decisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim uuid NOT NULL REFERENCES claims,
 actor uuid NOT NULL REFERENCES parties, approved boolean NOT NULL,
 reason text NOT NULL CHECK(trim(reason)<>''), decided_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decision_history ON decisions(claim,decided_at);
CREATE TABLE payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim uuid NOT NULL UNIQUE REFERENCES claims,
 request_key text UNIQUE NOT NULL CHECK(trim(request_key)<>''),
 amount numeric(14,2) NOT NULL CHECK(amount>0 AND amount<'Infinity'),
 state text NOT NULL CHECK(state IN ('pending','paid','failed'))
);
CREATE TABLE audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 entity text NOT NULL, action text NOT NULL, record_key jsonb NOT NULL,
 actor text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX audit_time ON audit(entity,occurred_at);
CREATE FUNCTION prevent_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'append only'; END $$;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON audit
FOR EACH STATEMENT EXECUTE FUNCTION prevent_change();
CREATE FUNCTION record_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE row_data jsonb;
BEGIN
 row_data := CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 INSERT INTO audit(entity,action,record_key,actor)
 VALUES(TG_TABLE_NAME,TG_OP,jsonb_strip_nulls(jsonb_build_object(
 'id',row_data->'id','code',row_data->'code','product',row_data->'product',
 'policy',row_data->'policy','party',row_data->'party','revision',row_data->'revision')),
 coalesce(nullif(current_setting('app.actor',true),''),session_user));
 RETURN NULL;
END $$;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['parties','products','coverage','policies','insured','premiums','claims','documents','decisions','payments']
 LOOP
 EXECUTE format('CREATE TRIGGER changes AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION record_change()',t);
 EXECUTE format('CREATE TRIGGER no_truncate BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION prevent_change()',t);
 END LOOP;
END $$;
COMMIT;
