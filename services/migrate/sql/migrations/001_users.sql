CREATE TABLE users.profile (
  id             uuid PRIMARY KEY,
  cognito_sub    text NOT NULL UNIQUE,
  email          text,
  phone          text,
  email_enabled  boolean NOT NULL DEFAULT true,
  sms_enabled    boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz
);

GRANT USAGE ON SCHEMA users TO atlas_users;
GRANT SELECT, INSERT, UPDATE ON users.profile TO atlas_users;
