-- Run once by the database administrator. Safe to repeat.
DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['atlas_migrator', 'atlas_users', 'atlas_catalog', 'atlas_orders', 'atlas_notifications']
  LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('CREATE ROLE %I LOGIN', role_name);
    END IF;
    -- The rds_iam role exists only on Aurora and RDS.
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'rds_iam') THEN
      EXECUTE format('GRANT rds_iam TO %I', role_name);
    END IF;
  END LOOP;
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- The administrator must be a member of a role to hand it ownership.
GRANT atlas_migrator TO CURRENT_USER;

CREATE SCHEMA IF NOT EXISTS atlas_meta AUTHORIZATION atlas_migrator;
CREATE SCHEMA IF NOT EXISTS users AUTHORIZATION atlas_migrator;
CREATE SCHEMA IF NOT EXISTS catalog AUTHORIZATION atlas_migrator;
CREATE SCHEMA IF NOT EXISTS orders AUTHORIZATION atlas_migrator;
CREATE SCHEMA IF NOT EXISTS notifications AUTHORIZATION atlas_migrator;
