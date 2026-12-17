BEGIN;
CREATE TABLE claim_workflows (
 claim uuid PRIMARY KEY REFERENCES claims,
 incident_key text UNIQUE NOT NULL,
 description text NOT NULL CHECK(length(trim(description)) BETWEEN 3 AND 1000),
 reviewer uuid NOT NULL REFERENCES accounts,
 appeal_reviewer uuid NOT NULL REFERENCES accounts,
 identity_verified boolean NOT NULL DEFAULT false,
 estimate numeric(14,2) NOT NULL CHECK(estimate>=0 AND estimate<'Infinity'),
 approved_amount numeric(14,2) CHECK(approved_amount>0 AND approved_amount<=estimate),
 rule_version text NOT NULL,
 terms uuid NOT NULL REFERENCES policy_terms,
 CHECK(reviewer<>appeal_reviewer)
);
CREATE TABLE identity_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim uuid NOT NULL REFERENCES claim_workflows,
 actor uuid NOT NULL REFERENCES accounts, matched boolean NOT NULL, checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE claim_appeals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim uuid NOT NULL UNIQUE REFERENCES claim_workflows,
 actor uuid NOT NULL REFERENCES accounts, reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 500),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE evidence_objects (
 document uuid PRIMARY KEY REFERENCES documents,
 media_type text NOT NULL CHECK(media_type IN ('text/plain','application/pdf','image/png','image/jpeg')),
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 1048576),
 uploaded_by uuid NOT NULL REFERENCES accounts,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE workflow_requests (
 actor uuid REFERENCES accounts, request_key uuid,
 fingerprint text NOT NULL, response jsonb NOT NULL,
 PRIMARY KEY(actor,request_key)
);
ALTER TABLE payments ADD COLUMN attempt int NOT NULL DEFAULT 1 CHECK(attempt>0);
CREATE TABLE payment_events (
 id uuid PRIMARY KEY,
 payment uuid NOT NULL REFERENCES payments,
 attempt int NOT NULL CHECK(attempt>0),
 outcome text NOT NULL CHECK(outcome IN ('paid','failed')),
 fingerprint text NOT NULL,
 event_time timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(payment,attempt)
);
CREATE TABLE notification_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 claim uuid NOT NULL REFERENCES claim_workflows,
 event text NOT NULL,
 channel text NOT NULL CHECK(channel IN ('email','sms')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sent','failed')),
 attempts int NOT NULL DEFAULT 0 CHECK(attempts>=0),
 last_signature text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_queue ON notification_outbox(state,created_at);
CREATE INDEX workflow_reviewer ON claim_workflows(reviewer);
CREATE INDEX workflow_appeal_reviewer ON claim_workflows(appeal_reviewer);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['claim_workflows','identity_checks','claim_appeals','evidence_objects','payment_events','notification_outbox'] LOOP
 EXECUTE format('CREATE TRIGGER changes AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION record_change()',t);
 EXECUTE format('CREATE TRIGGER no_truncate BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION prevent_change()',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['identity_checks','claim_appeals','evidence_objects','payment_events','workflow_requests'] LOOP
 EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION prevent_change()',t);
 END LOOP;
END $$;
CREATE FUNCTION preserve_managed_claim() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM claim_workflows WHERE claim=OLD.id) AND
 ROW(NEW.policy,NEW.party,NEW.product,NEW.coverage_code,NEW.loss_date,NEW.amount,NEW.request_key,NEW.created_at)
 IS DISTINCT FROM ROW(OLD.policy,OLD.party,OLD.product,OLD.coverage_code,OLD.loss_date,OLD.amount,OLD.request_key,OLD.created_at)
 THEN RAISE EXCEPTION 'claim submission is immutable'; END IF;
 IF EXISTS(SELECT 1 FROM claim_workflows WHERE claim=OLD.id) AND NEW.state<>OLD.state AND NOT (
  (OLD.state='submitted' AND NEW.state='review') OR
  (OLD.state IN ('review','appealed') AND NEW.state IN ('approved','rejected')) OR
  (OLD.state='rejected' AND NEW.state='appealed') OR
  (OLD.state='approved' AND NEW.state='settled')
 ) THEN RAISE EXCEPTION 'invalid managed claim transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER managed_claim_immutable BEFORE UPDATE ON claims FOR EACH ROW EXECUTE FUNCTION preserve_managed_claim();
CREATE FUNCTION preserve_workflow_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.claim,NEW.incident_key,NEW.description,NEW.reviewer,NEW.appeal_reviewer,NEW.estimate,NEW.rule_version,NEW.terms)
 IS DISTINCT FROM ROW(OLD.claim,OLD.incident_key,OLD.description,OLD.reviewer,OLD.appeal_reviewer,OLD.estimate,OLD.rule_version,OLD.terms)
 OR (OLD.identity_verified AND NOT NEW.identity_verified) THEN RAISE EXCEPTION 'workflow snapshot is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER workflow_snapshot_immutable BEFORE UPDATE ON claim_workflows FOR EACH ROW EXECUTE FUNCTION preserve_workflow_snapshot();
CREATE FUNCTION preserve_managed_payment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM claim_workflows WHERE claim=OLD.claim) THEN
   IF ROW(NEW.claim,NEW.amount,NEW.request_key) IS DISTINCT FROM ROW(OLD.claim,OLD.amount,OLD.request_key)
   THEN RAISE EXCEPTION 'settlement amount is immutable'; END IF;
   IF NOT ((NEW.state=OLD.state AND NEW.attempt=OLD.attempt) OR
      (OLD.state='pending' AND NEW.state IN ('failed','paid') AND NEW.attempt=OLD.attempt) OR
      (OLD.state='failed' AND NEW.state='pending' AND NEW.attempt=OLD.attempt+1))
   THEN RAISE EXCEPTION 'invalid settlement transition'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER managed_payment_immutable BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION preserve_managed_payment();
COMMIT;
