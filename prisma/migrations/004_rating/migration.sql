BEGIN;
ALTER TABLE quotes ADD COLUMN rating_details jsonb;
ALTER TABLE quotes ADD CONSTRAINT rating_detail_object CHECK(rating_details IS NULL OR jsonb_typeof(rating_details)='object');
CREATE FUNCTION preserve_quote_pricing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.product,NEW.coverage_code,NEW.starts,NEW.ends,NEW.limit_amount,NEW.deductible,NEW.premium,NEW.rule_version,NEW.rating_details)
 IS DISTINCT FROM ROW(OLD.product,OLD.coverage_code,OLD.starts,OLD.ends,OLD.limit_amount,OLD.deductible,OLD.premium,OLD.rule_version,OLD.rating_details)
 THEN RAISE EXCEPTION 'quote pricing is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER quote_pricing_immutable BEFORE UPDATE ON quotes FOR EACH ROW EXECUTE FUNCTION preserve_quote_pricing();
CREATE INDEX claims_created ON claims(created_at);
COMMIT;
