BEGIN;
CREATE TABLE accounts (
 id uuid PRIMARY KEY REFERENCES parties,
 email text UNIQUE NOT NULL CHECK(email=lower(email)),
 role text NOT NULL CHECK(role IN ('holder','agent','underwriter','claims','finance','admin')),
 password_hash text NOT NULL, enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account uuid NOT NULL REFERENCES accounts,
 digest text UNIQUE NOT NULL, expires timestamptz NOT NULL,
 revoked boolean NOT NULL DEFAULT false
);
CREATE INDEX session_owner ON sessions(account,expires);
CREATE TABLE assignments (
 policy uuid REFERENCES policies, staff uuid REFERENCES accounts, PRIMARY KEY(policy,staff)
);
CREATE TABLE evidence_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 document uuid NOT NULL UNIQUE REFERENCES documents,
 reviewer uuid NOT NULL REFERENCES accounts,
 reviewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER review_lock BEFORE UPDATE OR DELETE OR TRUNCATE ON evidence_reviews
FOR EACH STATEMENT EXECUTE FUNCTION prevent_change();
CREATE TRIGGER review_audit AFTER INSERT ON evidence_reviews FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE TRIGGER account_audit AFTER INSERT OR UPDATE OR DELETE ON accounts FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE FUNCTION record_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO audit(entity,action,record_key,actor) VALUES('assignments',TG_OP,
 CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END,
 coalesce(nullif(current_setting('app.actor',true),''),session_user));
 RETURN NULL;
END $$;
CREATE TRIGGER assignment_audit AFTER INSERT OR UPDATE OR DELETE ON assignments FOR EACH ROW EXECUTE FUNCTION record_assignment();
COMMIT;
