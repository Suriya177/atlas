CREATE TABLE notifications.delivery (
  event_id    uuid NOT NULL,
  channel     text NOT NULL CHECK (channel IN ('email', 'sms')),
  user_id     uuid NOT NULL,
  state       text NOT NULL CHECK (state IN ('CLAIMED', 'SENT', 'SKIPPED', 'FAILED')),
  claimed_at  timestamptz NOT NULL DEFAULT now(),
  sent_at     timestamptz,
  PRIMARY KEY (event_id, channel)
);
CREATE INDEX delivery_user_idx ON notifications.delivery (user_id, channel, sent_at);
CREATE INDEX delivery_age_idx ON notifications.delivery (claimed_at);

GRANT USAGE ON SCHEMA notifications TO atlas_notifications;
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.delivery TO atlas_notifications;
