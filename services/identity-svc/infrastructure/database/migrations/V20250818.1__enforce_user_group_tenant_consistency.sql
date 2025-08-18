CREATE OR REPLACE FUNCTION "identity".enforce_user_group_tenant_consistency()
RETURNS TRIGGER AS $$
DECLARE
  user_tenant UUID;
  group_tenant UUID;
BEGIN
  SELECT tenant_id INTO user_tenant FROM "identity"."users" WHERE id = NEW.user_id;
  SELECT tenant_id INTO group_tenant FROM "identity"."groups" WHERE id = NEW.group_id;
  IF user_tenant IS NULL OR group_tenant IS NULL THEN
    RAISE EXCEPTION 'User or Group does not exist for user_groups link';
  END IF;
  IF user_tenant <> group_tenant THEN
    RAISE EXCEPTION 'Cross-tenant user_groups link is not allowed (user tenant: %, group tenant: %)', user_tenant, group_tenant;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_user_group_tenant_consistency_tr
  BEFORE INSERT OR UPDATE ON "identity"."user_groups"
  FOR EACH ROW
  EXECUTE FUNCTION "identity".enforce_user_group_tenant_consistency();